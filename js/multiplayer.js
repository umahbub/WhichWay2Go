/**
 * Which Way to Go! (K2G Online) - Multiplayer & Room Lobby Network Manager
 * Provides zero-backend real-time multiplayer over public WebSockets (HiveMQ/EMQX)
 * with automatic BroadcastChannel fallback for local/multi-tab play.
 */
(function(window) {
  'use strict';

  const BROKER_URLS = [
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt'
  ];

  class MultiplayerManager {
    constructor() {
      this.clientId = 'client_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36).slice(-4);
      this.mqttClient = null;
      this.currentRoomId = null;
      this.isHost = false;
      this.localPlayer = null;
      this.roomState = null;
      this.heartbeatTimer = null;
      this.openRooms = new Map(); // roomId -> { roomId, hostName, maxPlayers, players, status, updatedAt }
      this.onlinePeers = new Map(); // clientId -> { clientId, inRoom, updatedAt }
      this.onlinePeers.set(this.clientId, { clientId: this.clientId, inRoom: false, updatedAt: Date.now() });
      this.presenceTimer = null;
      this.lastHelloReplyAt = 0;
      this.lastOnlineSummaryKey = '';
      this.processedMsgIds = new Set();
      this.outActionSeq = 0;
      this.roomSyncVersion = 0;
      this.lastRoomSyncVersion = 0;
      this.peerExpectedSeq = new Map(); // senderId -> next expected seq
      this.peerReorderBuffer = new Map(); // senderId -> Map(seq -> msg)
      
      this.onOpenRoomsChanged = null;
      this.onRoomStateChanged = null;
      this.onGameActionReceived = null;
      this.onChatMessageReceived = null;
      this.onConnectionStatusChanged = null;
      this.onOnlineCountChanged = null;

      this.localLobbyChannel = null;
      this.localPresenceChannel = null;
      this.localRoomChannel = null;

      this.initLocalChannels();
      this.connectBroker();
      this.startPresenceLoop();
      this.startRoomCleaner();
    }

    initLocalChannels() {
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this.localLobbyChannel = new BroadcastChannel('k2g_lobby_broadcast');
          this.localLobbyChannel.onmessage = (e) => {
            if (e.data) this.handleLobbyMessage(e.data);
          };
          this.localPresenceChannel = new BroadcastChannel('k2g_presence_broadcast');
          this.localPresenceChannel.onmessage = (e) => {
            if (e.data) this.handlePresenceMessage(e.data);
          };
        } catch (err) {
          console.warn('[Multiplayer] BroadcastChannel not supported:', err);
        }
      }
    }

    connectBroker(brokerIdx = 0) {
      if (typeof mqtt === 'undefined') {
        console.warn('[Multiplayer] MQTT.js not loaded. Operating in BroadcastChannel local mode.');
        if (this.onConnectionStatusChanged) this.onConnectionStatusChanged('local-only');
        return;
      }

      const brokerUrl = BROKER_URLS[brokerIdx % BROKER_URLS.length];
      console.log(`[Multiplayer] Connecting to WebSocket broker: ${brokerUrl}`);
      if (this.onConnectionStatusChanged) this.onConnectionStatusChanged('connecting');

      try {
        this.mqttClient = mqtt.connect(brokerUrl, {
          clientId: this.clientId,
          clean: true,
          connectTimeout: 5000,
          reconnectPeriod: 6000
        });

        this.mqttClient.on('connect', () => {
          console.log('[Multiplayer] Connected to WebSocket broker successfully!');
          if (this.onConnectionStatusChanged) this.onConnectionStatusChanged('online');
          
          // Subscribe to public lobby & live online presence topics
          this.mqttClient.subscribe('k2g/v1/lobby/discovery', { qos: 0 });
          this.mqttClient.subscribe('k2g/v1/presence', { qos: 0 });
          
          // If already in a room, resubscribe with QoS 1 for reliable game actions
          if (this.currentRoomId) {
            this.mqttClient.subscribe(`k2g/v1/room/${this.currentRoomId}`, { qos: 1 });
          }

          // Request discovery ping & announce live presence
          this.publishLobbyPing();
          this.publishPresence('PRESENCE_HELLO');
        });

        this.mqttClient.on('message', (topic, message) => {
          try {
            const data = JSON.parse(message.toString());
            if (topic === 'k2g/v1/lobby/discovery') {
              this.handleLobbyMessage(data);
            } else if (topic === 'k2g/v1/presence') {
              this.handlePresenceMessage(data);
            } else if (this.currentRoomId && topic === `k2g/v1/room/${this.currentRoomId}`) {
              this.handleRoomMessage(data);
            }
          } catch (e) {
            console.error('[Multiplayer] Failed to parse incoming message:', e);
          }
        });

        this.mqttClient.on('error', (err) => {
          console.warn('[Multiplayer] MQTT broker error:', err);
          if (this.onConnectionStatusChanged) this.onConnectionStatusChanged('error');
        });

        this.mqttClient.on('close', () => {
          if (this.onConnectionStatusChanged) this.onConnectionStatusChanged('disconnected');
        });
      } catch (err) {
        console.error('[Multiplayer] Exception initializing MQTT client:', err);
      }
    }

    // Generate random 6-character alphanumeric Game ID (e.g., K2G-4819)
    generateGameId() {
      const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      let id = 'K2G-';
      for (let i = 0; i < 4; i++) {
        id += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return id;
    }

    // ==========================================
    // LOBBY DISCOVERY & HEARTBEAT
    // ==========================================
    publishLobbyPing() {
      const payload = { type: 'LOBBY_PING', senderId: this.clientId, time: Date.now() };
      this.sendToLobby(payload);
    }

    sendToLobby(data) {
      const str = JSON.stringify(data);
      if (this.mqttClient && this.mqttClient.connected) {
        this.mqttClient.publish('k2g/v1/lobby/discovery', str);
      }
      if (this.localLobbyChannel) {
        this.localLobbyChannel.postMessage(data);
      }
    }

    handleLobbyMessage(data) {
      if (!data || !data.type) return;

      if (data.type === 'ROOM_HEARTBEAT') {
        const { roomId, hostName, maxPlayers, players, status } = data;
        if (!roomId) return;
        this.openRooms.set(roomId, {
          roomId,
          hostName,
          maxPlayers: maxPlayers || 4,
          players: players || [],
          playerCount: (players && players.length) || 1,
          status: status || 'WAITING',
          updatedAt: Date.now()
        });
        this.notifyOpenRoomsChanged();
      } else if (data.type === 'LOBBY_PING') {
        // If we are host, respond immediately with heartbeat
        if (this.isHost && this.currentRoomId && this.roomState) {
          this.broadcastRoomHeartbeat();
        }
      }
    }

    // ==========================================
    // LIVE ONLINE PRESENCE COUNTER
    // ==========================================
    startPresenceLoop() {
      // Announce on local BroadcastChannel right away (helps multi-tab testing even offline)
      this.publishPresence('PRESENCE_HELLO');

      if (this.presenceTimer) clearInterval(this.presenceTimer);
      this.presenceTimer = setInterval(() => {
        this.publishPresence('PRESENCE_BEAT');
      }, 10000);

      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        const sendLeave = () => this.publishPresence('PRESENCE_LEAVE');
        window.addEventListener('beforeunload', sendLeave);
        window.addEventListener('pagehide', sendLeave);
      }
    }

    publishPresence(type = 'PRESENCE_BEAT') {
      const inRoom = Boolean(this.currentRoomId);
      if (type !== 'PRESENCE_LEAVE') {
        this.onlinePeers.set(this.clientId, {
          clientId: this.clientId,
          inRoom: inRoom,
          updatedAt: Date.now()
        });
      }
      const payload = {
        type: type,
        clientId: this.clientId,
        inRoom: inRoom,
        time: Date.now()
      };
      const str = JSON.stringify(payload);
      if (this.mqttClient && this.mqttClient.connected) {
        this.mqttClient.publish('k2g/v1/presence', str, { qos: 0 });
      }
      if (this.localPresenceChannel) {
        try {
          this.localPresenceChannel.postMessage(payload);
        } catch (_) {}
      }
      if (type !== 'PRESENCE_LEAVE') {
        this.notifyOnlineCountChanged();
      }
    }

    handlePresenceMessage(data) {
      if (!data || !data.type || !data.clientId || data.clientId === this.clientId) return;

      if (data.type === 'PRESENCE_LEAVE') {
        if (this.onlinePeers.delete(data.clientId)) {
          this.notifyOnlineCountChanged();
        }
        return;
      }

      if (data.type === 'PRESENCE_HELLO' || data.type === 'PRESENCE_BEAT') {
        this.onlinePeers.set(data.clientId, {
          clientId: data.clientId,
          inRoom: Boolean(data.inRoom),
          updatedAt: Date.now()
        });
        this.notifyOnlineCountChanged();

        // Reply to newly arrived peers with a small jitter so they get an accurate count within ~0.5s
        if (data.type === 'PRESENCE_HELLO') {
          const now = Date.now();
          if (now - this.lastHelloReplyAt > 1500) {
            this.lastHelloReplyAt = now;
            const jitterMs = 100 + Math.floor(Math.random() * 450);
            setTimeout(() => this.publishPresence('PRESENCE_BEAT'), jitterMs);
          }
        }
      }
    }

    getOnlineSummary() {
      let inRooms = 0;
      for (const peer of this.onlinePeers.values()) {
        if (peer.inRoom) inRooms++;
      }
      return {
        total: Math.max(1, this.onlinePeers.size),
        inRooms: inRooms
      };
    }

    notifyOnlineCountChanged(force = false) {
      const summary = this.getOnlineSummary();
      const key = `${summary.total}_${summary.inRooms}`;
      if (!force && key === this.lastOnlineSummaryKey) return;
      this.lastOnlineSummaryKey = key;
      if (this.onOnlineCountChanged) {
        this.onOnlineCountChanged(summary);
      }
    }

    startRoomCleaner() {
      // Periodically purge stale rooms (>10s) and expired online presence peers (>25s)
      setInterval(() => {
        const now = Date.now();
        let roomsChanged = false;
        for (const [roomId, room] of this.openRooms.entries()) {
          if (now - room.updatedAt > 10000) {
            this.openRooms.delete(roomId);
            roomsChanged = true;
          }
        }
        if (roomsChanged) this.notifyOpenRoomsChanged();

        let peersChanged = false;
        for (const [cid, peer] of this.onlinePeers.entries()) {
          if (cid !== this.clientId && now - peer.updatedAt > 25000) {
            this.onlinePeers.delete(cid);
            peersChanged = true;
          }
        }
        if (peersChanged) this.notifyOnlineCountChanged();
      }, 3000);
    }

    notifyOpenRoomsChanged() {
      if (this.onOpenRoomsChanged) {
        const list = Array.from(this.openRooms.values()).sort((a, b) => b.updatedAt - a.updatedAt);
        this.onOpenRoomsChanged(list);
      }
    }

    // ==========================================
    // ROOM CREATION & MANAGEMENT
    // ==========================================
    createRoom(hostName, colorHex, maxPlayers = 4) {
      const roomId = this.generateGameId();
      this.currentRoomId = roomId;
      this.isHost = true;
      this.outActionSeq = 0;
      this.roomSyncVersion = 0;
      this.lastRoomSyncVersion = 0;
      this.peerExpectedSeq.clear();
      this.peerReorderBuffer.clear();

      this.localPlayer = {
        clientId: this.clientId,
        name: hostName || 'Host',
        color: colorHex || '#ef4444',
        isHost: true,
        isAi: false
      };

      this.roomState = {
        roomId: roomId,
        hostId: this.clientId,
        maxPlayers: maxPlayers,
        status: 'WAITING', // 'WAITING', 'PLAYING'
        players: [this.localPlayer],
        messages: []
      };

      this.initRoomNetworking(roomId);
      this.broadcastRoomHeartbeat();
      this.publishPresence('PRESENCE_BEAT');

      // Start periodic heartbeat
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        if (this.isHost && this.currentRoomId) {
          this.broadcastRoomHeartbeat();
        }
      }, 3000);

      if (this.onRoomStateChanged) this.onRoomStateChanged(this.roomState);
      return roomId;
    }

    joinRoom(roomId, playerName, colorHex) {
      const cleanedId = roomId.trim().toUpperCase();
      this.currentRoomId = cleanedId;
      this.isHost = false;
      this.outActionSeq = 0;
      this.roomSyncVersion = 0;
      this.lastRoomSyncVersion = 0;
      this.peerExpectedSeq.clear();
      this.peerReorderBuffer.clear();

      this.localPlayer = {
        clientId: this.clientId,
        name: playerName || 'Player',
        color: colorHex || '#3b82f6',
        isHost: false,
        isAi: false
      };

      this.roomState = {
        roomId: cleanedId,
        hostId: null,
        maxPlayers: 4,
        status: 'WAITING',
        players: [this.localPlayer],
        messages: []
      };

      this.initRoomNetworking(cleanedId);

      // Request join to room
      const joinMsg = {
        type: 'PLAYER_JOIN_REQUEST',
        roomId: cleanedId,
        player: this.localPlayer,
        msgId: this.generateMsgId(),
        time: Date.now()
      };
      this.sendToRoom(joinMsg);
      this.publishPresence('PRESENCE_BEAT');

      if (this.onRoomStateChanged) this.onRoomStateChanged(this.roomState);
      return cleanedId;
    }

    leaveRoom() {
      if (this.currentRoomId) {
        this.sendToRoom({
          type: 'PLAYER_LEAVE',
          clientId: this.clientId,
          playerName: this.localPlayer ? this.localPlayer.name : 'A player',
          msgId: this.generateMsgId(),
          time: Date.now()
        });

        if (this.localRoomChannel) {
          this.localRoomChannel.close();
          this.localRoomChannel = null;
        }
        if (this.mqttClient && this.mqttClient.connected) {
          this.mqttClient.unsubscribe(`k2g/v1/room/${this.currentRoomId}`);
        }
      }

      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }

      this.currentRoomId = null;
      this.isHost = false;
      this.roomState = null;
      this.publishPresence('PRESENCE_BEAT');
      if (this.onRoomStateChanged) this.onRoomStateChanged(null);
    }

    initRoomNetworking(roomId) {
      if (this.mqttClient && this.mqttClient.connected) {
        this.mqttClient.subscribe(`k2g/v1/room/${roomId}`, { qos: 1 });
      }

      if (typeof BroadcastChannel !== 'undefined') {
        if (this.localRoomChannel) this.localRoomChannel.close();
        this.localRoomChannel = new BroadcastChannel(`k2g_room_${roomId}`);
        this.localRoomChannel.onmessage = (e) => {
          if (e.data) this.handleRoomMessage(e.data);
        };
      }
    }

    broadcastRoomHeartbeat() {
      if (!this.roomState) return;
      const heartbeat = {
        type: 'ROOM_HEARTBEAT',
        roomId: this.roomState.roomId,
        hostName: this.localPlayer ? this.localPlayer.name : 'Host',
        maxPlayers: this.roomState.maxPlayers,
        players: this.roomState.players.map(p => ({ name: p.name, color: p.color, isAi: p.isAi })),
        status: this.roomState.status,
        time: Date.now()
      };
      this.sendToLobby(heartbeat);
    }

    addAiBotToRoom(botName, botColorHex) {
      if (!this.isHost || !this.roomState) return;
      if (this.roomState.players.length >= this.roomState.maxPlayers) return;

      const botPlayer = {
        clientId: 'bot_' + Math.random().toString(36).substr(2, 6),
        name: botName || `AI Bot ${this.roomState.players.length + 1}`,
        color: botColorHex || '#10b981',
        isHost: false,
        isAi: true
      };

      this.roomState.players.push(botPlayer);
      this.broadcastRoomSync();
      this.broadcastRoomHeartbeat();
      if (this.onRoomStateChanged) this.onRoomStateChanged(this.roomState);
    }

    removePlayerFromRoom(clientId) {
      if (!this.isHost || !this.roomState) return;
      this.roomState.players = this.roomState.players.filter(p => p.clientId !== clientId);
      this.broadcastRoomSync();
      this.broadcastRoomHeartbeat();
      if (this.onRoomStateChanged) this.onRoomStateChanged(this.roomState);
    }

    broadcastRoomSync() {
      if (!this.isHost || !this.roomState) return;
      this.roomSyncVersion++;
      const syncMsg = {
        type: 'ROOM_SYNC',
        roomState: this.roomState,
        syncVersion: this.roomSyncVersion,
        msgId: this.generateMsgId(),
        time: Date.now()
      };
      this.sendToRoom(syncMsg);
    }

    sendChatMessage(text) {
      if (!text || !this.currentRoomId || !this.localPlayer) return;
      const chatMsg = {
        type: 'CHAT_MESSAGE',
        senderName: this.localPlayer.name,
        senderColor: this.localPlayer.color,
        text: text.trim(),
        msgId: this.generateMsgId(),
        time: Date.now()
      };
      this.sendToRoom(chatMsg);
    }

    sendGameAction(actionType, actionData) {
      if (!this.currentRoomId) return;
      this.outActionSeq++;
      const msg = {
        type: 'GAME_ACTION',
        actionType: actionType,
        actionData: actionData,
        senderId: this.clientId,
        seq: this.outActionSeq,
        msgId: this.generateMsgId(),
        time: Date.now()
      };
      this.sendToRoom(msg);
    }

    sendToRoom(msg) {
      const str = JSON.stringify(msg);
      if (this.mqttClient && this.mqttClient.connected && this.currentRoomId) {
        this.mqttClient.publish(`k2g/v1/room/${this.currentRoomId}`, str, { qos: 1 });
      }
      if (this.localRoomChannel) {
        this.localRoomChannel.postMessage(msg);
      }
      // If chat message, immediately record locally too
      if (msg.type === 'CHAT_MESSAGE') {
        this.handleRoomMessage(msg);
      }
    }

    generateMsgId() {
      return this.clientId + '_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    }

    // ==========================================
    // ROOM MESSAGE DISPATCHER
    // ==========================================
    handleRoomMessage(msg) {
      if (!msg || !msg.type || !msg.msgId) return;
      if (this.processedMsgIds.has(msg.msgId)) return;
      this.processedMsgIds.add(msg.msgId);
      if (this.processedMsgIds.size > 200) {
        // Prune oldest
        const first = this.processedMsgIds.values().next().value;
        this.processedMsgIds.delete(first);
      }

      switch (msg.type) {
        case 'PLAYER_JOIN_REQUEST': {
          if (this.isHost && this.roomState) {
            const newP = msg.player;
            const existing = this.roomState.players.find(p => p.clientId === newP.clientId);
            if (!existing) {
              if (this.roomState.players.length < this.roomState.maxPlayers) {
                this.roomState.players.push(newP);
                this.broadcastRoomSync();
                this.broadcastRoomHeartbeat();
                if (this.onRoomStateChanged) this.onRoomStateChanged(this.roomState);
              }
            } else {
              this.broadcastRoomSync();
            }
          }
          break;
        }

        case 'ROOM_SYNC': {
          if (!this.isHost && msg.roomState) {
            if (typeof msg.syncVersion === 'number') {
              if (msg.syncVersion < this.lastRoomSyncVersion) break;
              this.lastRoomSyncVersion = msg.syncVersion;
            }
            this.roomState = msg.roomState;
            if (this.onRoomStateChanged) this.onRoomStateChanged(this.roomState);
          }
          break;
        }

        case 'PLAYER_LEAVE': {
          if (this.roomState) {
            this.roomState.players = this.roomState.players.filter(p => p.clientId !== msg.clientId);
            if (this.isHost) {
              this.broadcastRoomSync();
              this.broadcastRoomHeartbeat();
            }
            if (this.onRoomStateChanged) this.onRoomStateChanged(this.roomState);
          }
          break;
        }

        case 'CHAT_MESSAGE': {
          if (this.onChatMessageReceived) {
            this.onChatMessageReceived({
              senderName: msg.senderName,
              senderColor: msg.senderColor,
              text: msg.text,
              time: msg.time
            });
          }
          break;
        }

        case 'GAME_ACTION': {
          // If action originated from other player, deliver in strict per-sender causal sequence
          if (this.onGameActionReceived && msg.senderId !== this.clientId) {
            if (typeof msg.seq !== 'number') {
              this.onGameActionReceived(msg.actionType, msg.actionData);
              break;
            }
            const sender = msg.senderId;
            if (msg.actionType === 'START_GAME') {
              // START_GAME anchors sequence tracking for a new match from Host
              this.peerExpectedSeq.set(sender, msg.seq + 1);
              this.onGameActionReceived(msg.actionType, msg.actionData);
              const buf = this.peerReorderBuffer.get(sender);
              if (buf) {
                while (buf.has(this.peerExpectedSeq.get(sender))) {
                  const nextSeq = this.peerExpectedSeq.get(sender);
                  const nextMsg = buf.get(nextSeq);
                  buf.delete(nextSeq);
                  this.peerExpectedSeq.set(sender, nextSeq + 1);
                  this.onGameActionReceived(nextMsg.actionType, nextMsg.actionData);
                }
              }
              break;
            }

            if (!this.peerExpectedSeq.has(sender)) {
              this.peerExpectedSeq.set(sender, 1);
            }
            const expected = this.peerExpectedSeq.get(sender);
            if (msg.seq === expected) {
              this.peerExpectedSeq.set(sender, expected + 1);
              this.onGameActionReceived(msg.actionType, msg.actionData);
              const buf = this.peerReorderBuffer.get(sender);
              if (buf) {
                while (buf.has(this.peerExpectedSeq.get(sender))) {
                  const nextSeq = this.peerExpectedSeq.get(sender);
                  const nextMsg = buf.get(nextSeq);
                  buf.delete(nextSeq);
                  this.peerExpectedSeq.set(sender, nextSeq + 1);
                  this.onGameActionReceived(nextMsg.actionType, nextMsg.actionData);
                }
              }
            } else if (msg.seq > expected) {
              if (!this.peerReorderBuffer.has(sender)) {
                this.peerReorderBuffer.set(sender, new Map());
              }
              this.peerReorderBuffer.get(sender).set(msg.seq, msg);
            }
          }
          break;
        }
      }
    }
  }

  window.K2GMultiplayer = new MultiplayerManager();

})(window);
