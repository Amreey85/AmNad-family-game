export type Lang = "en" | "ms";
const T = {
  tagline: ["Hold to fly. Let go to glide down.", "Tekan untuk terbang. Lepas untuk turun."],
  play: ["Play", "Main"], again: ["Fly again", "Terbang lagi"], home: ["Home", "Utama"], resume: ["Keep flying", "Teruskan"], paused: ["Paused", "Dijeda"],
  hangar: ["Hangar", "Hangar"], missions: ["Missions", "Misi"], close: ["Close game", "Tutup permainan"], back: ["Back", "Kembali"],
  soundOn: ["Turn sound on", "Hidupkan bunyi"], soundOff: ["Turn sound off", "Matikan bunyi"], pause: ["Pause", "Jeda"], language: ["Bahasa Malaysia", "English"],
  level: ["Choose a level", "Pilih tahap"],
  tiny: ["Little Pilot", "Juruterbang Cilik"], explorer: ["Explorer", "Peneroka"], captain: ["Captain", "Kapten"], legend: ["Legend", "Legenda"],
  "tiny.age": ["Ages 3 to 5", "Umur 3 hingga 5"], "explorer.age": ["Ages 6 to 8", "Umur 6 hingga 8"], "captain.age": ["Ages 9 to 12", "Umur 9 hingga 12"], "legend.age": ["Teens and grown-ups", "Remaja dan dewasa"],
  "tiny.hint": ["Slow and gentle, with a co-pilot to help", "Perlahan dan lembut, dengan pembantu juruterbang"],
  "explorer.hint": ["A little faster. Watch out for comets", "Lebih laju sedikit. Awas komet"],
  "captain.hint": ["Fast, with comets, spinners and light beams", "Laju, dengan komet, palang berputar dan pancaran cahaya"],
  "legend.hint": ["Full speed and only one heart", "Kelajuan penuh dan satu nyawa sahaja"],
  best: ["Best {n} m", "Terbaik {n} m"], noBest: ["No flight yet", "Belum terbang"], family: ["{name} leads: {n} m", "{name} mendahului: {n} m"],
  hold: ["Press and hold to fly", "Tekan dan tahan untuk terbang"], jump: ["Tap to jump. Tap twice to jump higher", "Ketik untuk lompat. Ketik dua kali untuk lebih tinggi"],
  shield: ["Bubble shield!", "Perisai buih!"], magnet: ["Coin magnet!", "Magnet syiling!"], double: ["Double coins!", "Syiling berganda!"], turbo: ["Turbo!", "Turbo!"], heart: ["Extra heart!", "Tambah nyawa!"],
  buggy: ["Moon buggy!", "Kereta bulan!"], glider: ["Paper glider!", "Pesawat kertas!"], near: ["So close!", "Nyaris!"], smash: ["Smash!", "Rempuh!"], phew: ["Saved!", "Selamat!"], ouch: ["Oops!", "Alamak!"],
  world0: ["Sunny Meadow", "Padang Ceria"], world1: ["Candy Hills", "Bukit Gula-gula"], world2: ["Moon Valley", "Lembah Bulan"], world3: ["Aurora Ice", "Ais Aurora"],
  over0: ["Good try! Ready to go again?", "Cubaan yang baik! Jom cuba lagi?"], over1: ["Nice flying!", "Terbang yang bagus!"], over2: ["Great flying!", "Terbang yang hebat!"], over3: ["Amazing flying!", "Terbang yang luar biasa!"],
  newBest: ["New personal best!", "Rekod peribadi baharu!"], newFamily: ["New family record!", "Rekod keluarga baharu!"], next: ["{n} m to go for the next star", "{n} m lagi untuk bintang seterusnya"], allStars: ["All three stars earned", "Ketiga-tiga bintang diperoleh"],
  coins: ["coins", "syiling"], distance: ["Distance", "Jarak"], coinsWon: ["Coins", "Syiling"], rank: ["Family rank", "Kedudukan keluarga"], hearts: ["{n} hearts left", "Tinggal {n} nyawa"], starsOf: ["{n} of 3 stars", "{n} daripada 3 bintang"],
  pilots: ["Pilots", "Juruterbang"], ships: ["Ships and trails", "Roket dan ekor"], power: ["Power-ups", "Kuasa"],
  bunny: ["Bunny", "Arnab"], bear: ["Bear", "Beruang"], cat: ["Cat", "Kucing"], panda: ["Panda", "Panda"], unicorn: ["Unicorn", "Unikorn"],
  tangerine: ["Tangerine", "Oren"], mint: ["Mint", "Pudina"], sky: ["Sky", "Langit"], berry: ["Berry", "Beri"], rainbow: ["Rainbow", "Pelangi"],
  "up.magnet": ["Coin magnet", "Magnet syiling"], "up.double": ["Double coins", "Syiling berganda"], "up.turbo": ["Turbo", "Turbo"], lasts: ["Lasts {n} seconds", "Bertahan {n} saat"], max: ["Full", "Penuh"],
  need: ["{n} more coins needed", "Perlu {n} syiling lagi"], chosen: ["Chosen", "Dipilih"], buy: ["Buy {name} for {n} coins", "Beli {name} dengan {n} syiling"], pickA: ["Choose {name}", "Pilih {name}"], bought: ["{name} is yours!", "{name} milik anda!"],
  "m.coins": ["Collect {n} coins in one flight", "Kumpul {n} syiling dalam satu penerbangan"], "m.dist": ["Fly {n} m in one flight", "Terbang {n} m dalam satu penerbangan"], "m.near": ["Zoom close past {n} zappers", "Terbang hampir dengan {n} palang elektrik"],
  "m.boxes": ["Open {n} mystery boxes", "Buka {n} kotak misteri"], "m.smashed": ["Smash {n} zappers with turbo", "Rempuh {n} palang dengan turbo"], "m.pickups": ["Catch {n} power bubbles", "Tangkap {n} buih kuasa"], "m.air": ["Fly {n} m without landing", "Terbang {n} m tanpa mendarat"], "m.runs": ["Play {n} flights", "Main {n} penerbangan"],
  mission: ["Mission done! +{n} coins", "Misi selesai! +{n} syiling"], missionsHint: ["Finish a mission to win coins. A new one takes its place.", "Selesaikan misi untuk menang syiling. Misi baharu akan menggantikannya."],
  you: ["You", "Anda"], yourBest: ["Your best", "Rekod anda"], start: ["Go!", "Mula!"], noWebgl: ["This device can't show 3D games. Try updating the browser.", "Peranti ini tidak dapat memaparkan permainan 3D. Cuba kemas kini pelayar."],
} satisfies Record<string, [string, string]>;
export type Key = keyof typeof T;
let lang: Lang = "en";
export const setLang = (l: Lang) => ((lang = l), (document.documentElement.lang = l));
export const getLang = () => lang;
export function t(key: Key, v: Record<string, string | number> = {}) {
  return (T[key] as [string, string])[lang === "ms" ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
}
