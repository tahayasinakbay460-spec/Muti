// Tam ekran kameralı canlı yayının ses + görüntü bağlantısı (bkz. backend services/live_service.py).
// Yayıncı mikrofon + kamera gönderir, izleyiciler yalnızca alır. İkisi aynı kanalda: ses ile görüntü
// senkron kalır, izleyicinin dakikası bir kez sayılır. Sağlayıcıyı sunucu söyler:
//   agora → herkes Agora'daki "live-<oda id>" kanalına girer; yayıncı "host", izleyiciler "audience"
//   mesh  → yayıncının tarayıcısı ses + görüntüyü her izleyiciye ayrı gönderir; bağlantı mesajları
//           oda kanalından (`live:signal`) taşınır. İzleyici sayısı sınırlı (info.max_viewers).
//
// Ekran şunları verir: info (GET /rooms/:id/camera/join), me, stageEl (görüntünün çizileceği kutu),
// channel (oda WebSocket'i, yalnızca mesh), refreshInfo, onError(mesaj), onNeedsTap() (tarayıcı sesi
// dokunmadan çalmıyor: ekran "Sesi aç" tuşu gösterir).
import { loadSdk } from './agora.js';
import { requireMedia } from './secure.js';
import { watchMedia, onAutoplayBlocked } from './playback.js';

export async function connectLiveVideo(options) {
  requireMedia();
  const video = options.info.provider === 'agora' ? new AgoraLiveVideo(options) : new MeshLiveVideo(options);
  try {
    await video.start();
  } catch (error) {
    video.close();
    throw error;
  }
  return video;
}

function mediaErrorText(error) {
  if (error?.name === 'NotAllowedError' || error?.code === 'PERMISSION_DENIED') {
    return 'Kamera/mikrofon izni verilmedi. Tarayıcı ayarlarından izin ver.';
  }
  if (error?.name === 'NotFoundError' || error?.code === 'DEVICE_NOT_FOUND') return 'Kamera ya da mikrofon bulunamadı.';
  return 'Kamera açılamadı.';
}

// Yayına çıkmadan önce yayıncının kendini görmesi (yalnızca bu tarayıcıda, kimseye gitmez)
export async function startPreview(stageEl, facingMode = 'user') {
  requireMedia();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false,
    });
  } catch (error) {
    throw Object.assign(new Error(mediaErrorText(error)), { code: 'camera_denied' });
  }
  const element = videoElement(stageEl, { muted: true, mirror: facingMode === 'user' });
  element.srcObject = stream;
  return { stop: () => stream.getTracks().forEach((track) => track.stop()) };
}

function videoElement(stageEl, { muted = false, mirror = false } = {}) {
  const element = document.createElement('video');
  Object.assign(element, { autoplay: true, playsInline: true, muted });
  if (mirror) element.style.transform = 'scaleX(-1)';
  stageEl.replaceChildren(element);
  return element;
}

class AgoraLiveVideo {
  // stageIds: sahnedekiler (yayıncı + konuklar). Yalnızca onların görüntüsü/sesi çizilir; başkası
  // değiştirilmiş bir uygulamayla gönderse de görünmez. Her kişinin kendi kutusu (tile) var; ekran
  // kişi sayısına göre bölünür (1 tam ekran, 2 yan yana, 3-4 dörtlü, 5-6 altılı).
  constructor({ info, me, stageEl, stageIds, refreshInfo, onError = () => {}, onNeedsTap = () => {} }) {
    Object.assign(this, { info, me, stageEl, refreshInfo, onError, onNeedsTap });
    this.isStreamer = info.can_publish;
    this.stage = stageIds?.length ? [...stageIds] : [info.streamer_id];
    this.closed = false;
    this.facingMode = 'user';
    this.stageEl.replaceChildren();
    this.stageEl.classList.add('stage-grid');
    this.layout();
  }

  // Kişinin kutusu (yoksa açılır). Sıra sahne sırasıdır: PK'de ilk yarı kırmızı, ikinci yarı mavi.
  tileFor(uid) {
    let tile = this.stageEl.querySelector(`[data-uid="${uid}"]`);
    if (!tile) {
      tile = document.createElement('div');
      tile.className = 'live-tile';
      tile.dataset.uid = uid;
      this.stageEl.append(tile);
    }
    return tile;
  }

  layout() {
    const order = new Map(this.stage.map((uid, index) => [String(uid), index]));
    this.stageEl.querySelectorAll('.live-tile').forEach((tile) => {
      if (!order.has(tile.dataset.uid)) tile.remove();
      else tile.style.order = order.get(tile.dataset.uid);
    });
    // Sahnede olup henüz görüntüsü gelmeyenlerin de kutusu dursun (yer değiştirip zıplamasın)
    this.stage.forEach((uid) => this.tileFor(uid));
    this.stageEl.dataset.count = String(this.stage.length);
  }

  // Sahne değişti (konuk geldi / indi): kutuları güncelle, yeni geleni dinle, ineni bırak
  async setStage(ids) {
    this.stage = [...ids];
    this.layout();
    for (const user of this.client?.remoteUsers || []) {
      if (!this.stage.includes(user.uid)) continue;
      if (user.hasVideo && !user.videoTrack) await this.subscribe(user, 'video');
      if (user.hasAudio && !user.audioTrack) await this.subscribe(user, 'audio');
    }
  }

  async subscribe(user, mediaType) {
    if (this.closed || !this.stage.includes(user.uid)) return;
    try {
      await this.client.subscribe(user, mediaType);
    } catch {
      return;   // bu arada sahneden indi ya da çıktı
    }
    if (mediaType === 'video') user.videoTrack.play(this.tileFor(user.uid), { fit: 'cover' });
    else {
      user.audioTrack.play();
      if (this.outputMuted) user.audioTrack.setVolume(0);
    }
  }

  async start() {
    const AgoraRTC = await loadSdk();
    this.AgoraRTC = AgoraRTC;
    // Tarayıcının durdurduğu görüntüyü kendiliğinden yeniden başlat (bkz. playback.js)
    this.unwatch = [watchMedia(this.stageEl)];
    this.unwatch.push(onAutoplayBlocked(AgoraRTC, () => this.onNeedsTap(() => this.client?.remoteUsers.forEach((u) => u.audioTrack?.play()))));
    this.client = AgoraRTC.createClient({ mode: 'live', codec: 'vp8' });
    await this.client.setClientRole(this.isStreamer ? 'host' : 'audience');
    this.client.on('user-published', (user, mediaType) => this.subscribe(user, mediaType));
    this.client.on('user-unpublished', (user, mediaType) => {
      // Görüntü kalktı: kutudaki video gider, ad etiketi kalır
      if (mediaType === 'video') this.stageEl.querySelectorAll(`[data-uid="${user.uid}"] > :not(.live-tile-name)`).forEach((el) => el.remove());
    });
    this.client.on('token-privilege-will-expire', async () => {
      try {
        this.info = await this.refreshInfo();
        await this.client.renewToken(this.info.token);
      } catch { /* yenilenemezse süre dolunca bağlantı kapanır; ekran "yayın bitti" der */ }
    });
    await this.client.join(this.info.app_id, this.info.channel, this.info.token, this.me.id);
    if (!this.isStreamer || this.closed) return;
    try {
      [this.mic, this.camera] = await AgoraRTC.createMicrophoneAndCameraTracks(
        { AEC: true, ANS: true, AGC: true },
        { encoderConfig: this.info.video_profile || '480p_1', facingMode: this.facingMode },
      );
    } catch (error) {
      throw Object.assign(new Error(mediaErrorText(error)), { code: 'camera_denied' });
    }
    this.camera.play(this.tileFor(this.me.id), { mirror: true, fit: 'cover' });
    if (!this.closed) await this.client.publish([this.mic, this.camera]);
  }

  async setMicEnabled(enabled) { await this.mic?.setEnabled(enabled); }

  // İzleyici yayının sesini yalnızca kendi cihazında kapatır/açar (yayıncıya etkisi yok)
  setOutputMuted(muted) {
    this.outputMuted = muted;
    this.client?.remoteUsers.forEach((user) => user.audioTrack?.setVolume(muted ? 0 : 100));
  }

  // Ön / arka kamera (telefonda)
  async switchCamera() {
    if (!this.camera) return;
    const devices = await this.AgoraRTC.getCameras();
    if (devices.length < 2) return;
    const current = this.camera.getTrackLabel();
    const next = devices.find((d) => d.label !== current) || devices[0];
    await this.camera.setDevice(next.deviceId);
  }

  close() {
    this.closed = true;
    this.mic?.close();
    this.camera?.close();
    this.unwatch?.forEach((stop) => stop());
    this.client?.removeAllListeners();
    this.client?.leave().catch(() => {});
    this.stageEl.classList.remove('stage-grid');
    delete this.stageEl.dataset.count;
  }
}

class MeshLiveVideo {
  constructor({ info, me, stageEl, channel, onError = () => {}, onNeedsTap = () => {} }) {
    Object.assign(this, { info, me, stageEl, channel, onError, onNeedsTap });
    this.isStreamer = info.can_publish;
    this.peers = new Map();   // karşı taraf id → RTCPeerConnection
    this.facingMode = 'user';
    this.onSignal = (signal) => this.handleSignal(signal);
    this.onLeft = ({ user_id: userId }) => this.dropPeer(userId);
  }

  async start() {
    this.unwatch = watchMedia(this.stageEl);
    this.channel.on('live:signal', this.onSignal).on('room:user_left', this.onLeft);
    if (this.isStreamer) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: { facingMode: this.facingMode, width: { ideal: 640 }, height: { ideal: 960 } },
        });
      } catch (error) {
        throw Object.assign(new Error(mediaErrorText(error)), { code: 'camera_denied' });
      }
      // Kendi sesimizi duymayalım (muted); izleyiciye giden akış etkilenmez
      videoElement(this.stageEl, { muted: true, mirror: true }).srcObject = new MediaStream(this.stream.getVideoTracks());
      return;
    }
    // İzleyici bağlantıyı kendisi ister: yalnızca alacağını söyleyen bir teklif gönderir
    const pc = this.createPeer(this.info.streamer_id);
    pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.addTransceiver('video', { direction: 'recvonly' });
    await pc.setLocalDescription(await pc.createOffer());
    this.send(this.info.streamer_id, { description: pc.localDescription.toJSON() });
  }

  // Mesh'te konuk yok (sunucu izin vermez); arayüz aynı olsun diye boş
  setStage() {}

  send(to, signal) { this.channel.send('live:signal', { to, ...signal }); }

  createPeer(userId) {
    const pc = new RTCPeerConnection({ iceServers: this.info.ice_servers });
    pc.pendingCandidates = [];
    this.peers.set(userId, pc);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.send(userId, { candidate: candidate.toJSON() });
    };
    pc.ontrack = ({ streams: [remote] }) => {
      // Ses de görüntü de aynı <video> öğesinde çalar
      let element = this.stageEl.querySelector('video');
      if (!element) element = videoElement(this.stageEl);
      if (element.srcObject !== remote) element.srcObject = remote;
      element.play().catch(() => {
        // Tarayıcı sesli videoyu dokunmadan oynatmadı: önce sessiz başlat, "Sesi aç" tuşu çıksın
        element.muted = true;
        element.play().catch(() => {});
        this.onNeedsTap(() => { element.muted = Boolean(this.outputMuted); element.play().catch(() => {}); });
      });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && !this.isStreamer) this.onError('Yayına bağlanılamadı. Ağın izin vermiyor olabilir.');
    };
    return pc;
  }

  async handleSignal({ from, description, candidate }) {
    // İzleyici yalnızca yayıncıdan gelen mesajı dinler; yayıncı herkesin teklifini kabul eder (sınıra kadar)
    if (!this.isStreamer && from !== this.info.streamer_id) return;
    let pc = this.peers.get(from);
    try {
      if (description?.type === 'offer' && this.isStreamer) {
        if (!pc) {
          if (this.peers.size >= (this.info.max_viewers || 8)) return;   // telefonun yükleme hızı sınırı
          pc = this.createPeer(from);
          this.stream.getTracks().forEach((track) => pc.addTrack(track, this.stream));
        }
        await pc.setRemoteDescription(description);
        await pc.setLocalDescription(await pc.createAnswer());
        this.send(from, { description: pc.localDescription.toJSON() });
      } else if (description && pc) {
        await pc.setRemoteDescription(description);
      } else if (candidate && pc) {
        if (!pc.remoteDescription) return void pc.pendingCandidates.push(candidate);
        await pc.addIceCandidate(candidate).catch(() => {});
      }
      if (pc?.remoteDescription) {
        for (const queued of pc.pendingCandidates.splice(0)) await pc.addIceCandidate(queued).catch(() => {});
      }
    } catch {
      if (!this.isStreamer) this.onError('Yayına bağlanılamadı.');
    }
  }

  async setMicEnabled(enabled) { this.stream?.getAudioTracks().forEach((t) => { t.enabled = enabled; }); }

  // İzleyici yayının sesini yalnızca kendi cihazında kapatır/açar
  setOutputMuted(muted) {
    this.outputMuted = muted;
    const element = this.stageEl.querySelector('video');
    if (element && !this.isStreamer) element.muted = muted;
  }

  // Ön / arka kamera: yeni kamerayı açıp bütün izleyici bağlantılarında görüntüyü değiştirir
  async switchCamera() {
    if (!this.stream) return;
    this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
    let fresh;
    try {
      fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facingMode } });
    } catch {
      return;
    }
    const [track] = fresh.getVideoTracks();
    const [old] = this.stream.getVideoTracks();
    this.peers.forEach((pc) => pc.getSenders().find((s) => s.track?.kind === 'video')?.replaceTrack(track));
    this.stream.removeTrack(old);
    old.stop();
    this.stream.addTrack(track);
    const element = this.stageEl.querySelector('video');
    element.style.transform = this.facingMode === 'user' ? 'scaleX(-1)' : '';
    element.srcObject = new MediaStream([track]);
  }

  dropPeer(userId) {
    this.peers.get(userId)?.close();
    this.peers.delete(userId);
  }

  close() {
    this.unwatch?.();
    this.channel.off('live:signal', this.onSignal);
    this.channel.off('room:user_left', this.onLeft);
    this.peers.forEach((pc) => pc.close());
    this.peers.clear();
    this.stream?.getTracks().forEach((track) => track.stop());
  }
}
