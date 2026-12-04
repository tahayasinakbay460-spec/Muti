// Hızlı oyun maçında oyuncuların sesli sohbeti (mikrofon + hoparlör). Bota karşı yok.
// Dört kişilik masada (101 Okey) Agora/LiveKit varken grup halinde: katılan hemen kanala girer.
//
// AKIŞ (sunucu: backend realtime/play.py, "Maç içi sesli sohbet"):
//   mikrofona dokun → `play:voice_join` → karşı tarafa davet gider, onun ekranında tuş parlar
//   ikisi de katılınca sunucu `play:voice` ready=true + bağlantı bilgisi yollar → ses bağlanır
// Ses bağlantısının kendisi birebir aramadakiyle aynı kod (voice/call-media.js): sağlayıcı Agora ise
// iki taraf "match-<id>" kanalına girer; mesh ise tarayıcılar doğrudan bağlanır ve aradaki bağlantı
// mesajlarını sunucu `play:voice_signal` ile taşır.
//
// Hoparlör tuşu karşı tarafın sesini açar/kapatır. (Telefonda sesin kulaklıktan mı hoparlörden mi
// çıkacağını web sayfası seçemez; bunu telefonun kendisi belirler.)
import { onInbox, sendInbox } from './inbox.js';
import { toast } from './ui.js';

export function createMatchVoice({ meId, onChange }) {
  const voice = {
    status: 'off',          // off | waiting | connecting | live
    invited: false,         // rakip katıldı, ben henüz katılmadım
    joined: [],             // sesli sohbete katılanlar (kullanıcı id; masada kimin mikrofonu var)
    mic: true,
    speaker: true,
  };
  let media = null;
  let info = null;
  let signalHandler = null;
  const early = [];        // bağlantı kurulmadan gelen mesajlar
  const holder = document.createElement('div');
  holder.hidden = true;
  const localEl = document.createElement('div');
  const remoteEl = document.createElement('div');
  holder.append(localEl, remoteEl);
  document.body.append(holder);

  const set = (patch) => {
    Object.assign(voice, patch);
    onChange(voice);
  };

  async function connect(joinInfo, initiator) {
    info = joinInfo;
    set({ status: 'connecting' });
    try {
      const { connectCallMedia } = await import('./voice/call-media.js');
      const created = await connectCallMedia({
        info, me: { id: meId }, isCaller: initiator, video: false, localEl, remoteEl,
        refreshInfo: async () => info,
        sendSignal: (data) => sendInbox('play:voice_signal', data),
        onSignal: (handler) => {
          signalHandler = handler;
          early.splice(0).forEach(handler);
          return () => { signalHandler = null; };
        },
        onError: (text) => toast(text, 'error'),
      });
      if (voice.status !== 'connecting') {
        created.close();         // bu arada kapatıldı
        return;
      }
      media = created;
      await media.setMicEnabled(voice.mic);
      media.setSpeakerEnabled?.(voice.speaker);
      set({ status: 'live' });
    } catch (error) {
      toast(error.message || 'Sesli sohbet açılamadı.', 'error');
      leave();
    }
  }

  function drop() {
    media?.close();
    media = null;
    signalHandler = null;
    early.length = 0;
  }

  const offs = [
    onInbox('play:voice', (payload) => {
      const joined = payload.joined || [];
      const iAmIn = joined.includes(meId);
      voice.joined = joined;
      if (!iAmIn) {
        drop();
        set({ status: 'off', invited: joined.length > 0 });
        return;
      }
      if (payload.ready) {
        if (!media && voice.status !== 'connecting') connect(payload.info, payload.initiator);
      } else {
        // Rakip henüz katılmadı ya da çıktı: bağlantı kapanır, beklemeye geçilir
        if (media) toast('Rakip sesli sohbetten çıktı');
        drop();
        set({ status: 'waiting', invited: false });
      }
    }),
    onInbox('play:voice_signal', (signal) => {
      if (signalHandler) signalHandler(signal);
      else early.push(signal);
    }),
  ];

  function join() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Bu tarayıcıda mikrofon kullanılamıyor.', 'error');
      return;
    }
    set({ status: 'waiting', invited: false });
    sendInbox('play:voice_join', {});
  }

  function leave() {
    const wasIn = voice.status !== 'off';
    drop();
    set({ status: 'off', invited: false, joined: voice.joined.filter((id) => id !== meId) });
    if (wasIn) sendInbox('play:voice_leave', {});
  }

  async function toggleMic() {
    voice.mic = !voice.mic;
    await media?.setMicEnabled(voice.mic);
    onChange(voice);
  }

  function toggleSpeaker() {
    voice.speaker = !voice.speaker;
    media?.setSpeakerEnabled?.(voice.speaker);
    onChange(voice);
  }

  function dispose() {
    leave();
    offs.forEach((off) => off());
    holder.remove();
  }

  return { state: voice, join, leave, toggleMic, toggleSpeaker, dispose, reset: () => { drop(); set({ status: 'off', invited: false }); } };
}
