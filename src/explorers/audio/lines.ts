/**
 * Every narration line, keyed by clip name. English lines have recorded
 * clips in public/voice/en, Bahasa Malaysia in public/voice/ms (device voice
 * is only a fallback). English letters and picture words are kept in BM mode
 * ("A untuk apple. Epal!"), so children learn the alphabet bilingually.
 */
import { LETTERS } from '../abc/letters';
import { STUDIO_LINES } from './studioLines';
import { TOWN_LINES } from './townLines';
import { WORLD_LINES } from './worldLines';

const MS_WORDS: Record<string, string> = {
  apple: 'epal', ball: 'bola', cat: 'kucing', duck: 'itik', egg: 'telur', fish: 'ikan', grapes: 'anggur', hat: 'topi',
  igloo: 'iglu', juice: 'jus', kite: 'layang-layang', leaf: 'daun', moon: 'bulan', nest: 'sarang', octopus: 'sotong kurita',
  panda: 'panda', queen: 'permaisuri', rainbow: 'pelangi', sun: 'matahari', tree: 'pokok', umbrella: 'payung', van: 'van',
  watermelon: 'tembikai', xylophone: 'zilofon', 'yo-yo': 'yo-yo', zebra: 'zebra',
};

const EN: Record<string, string> = {
  welcome: 'Welcome to Little Explorers World! Tap a place to start your adventure!',
  pick_buddy: 'Who do you want to explore with today? Tap a friend!',
  abc_intro: "Hoot hoot! Welcome to ABC Adventure! I'm Professor Hoot. Let's play with letters!",
  abc_menu: "Tap the letter garden, the balloons, or Bun-Bun's picnic!",
  garden_intro: 'This is the Letter Garden. Tap a letter block to hear its sound!',
  hunt_intro: "Let's pop some balloons! Listen carefully.",
  hunt_prompt: 'Can you find the letter',
  hunt_lower: 'Can you find the little letter',
  feed_intro: "Fill Bun-Bun's picnic basket! Drag the picture that starts with the sound.",
  feed_prompt: 'Which one starts with',
  try_again: "Hmm, not that one. Let's try together!",
  praise_1: 'Amazing!',
  praise_2: 'You did it!',
  praise_3: 'Wonderful!',
  praise_4: 'Great job, explorer!',
  praise_5: 'Super listening!',
  praise_6: "You're a letter star!",
  round_done: "Hooray! You finished the round! Here's a shiny star for you!",
  sticker: 'You found a new sticker!',
  all_letters: 'Wow! You found all twenty-six letters!',
  coming_soon: "This world is still being built. Let's play in ABC Adventure!",
  rescue_go: "Off to Rescue Heroes City! Let's go, heroes!",
  break_time: 'Great playing today! Time for a little rest. Ask a grown-up to keep playing.',
  back_home: 'Back to the world map!',
  hoot_hello: 'Hoot hoot! Letters are fun!',
  bun_yum: 'Yum yum! Thank you, friend!',
  duck_hello: 'Quack quack! Hello!',
  drag_hint: 'Drag it to Bun-Bun!',
  garden_more: 'Tap another letter block!',
  choose_game: 'What shall we play next?',
};

const MS: Record<string, string> = {
  welcome: 'Selamat datang ke Dunia Penjelajah Cilik! Sentuh satu tempat untuk mula mengembara!',
  pick_buddy: 'Siapa kawan kamu hari ini? Sentuh seorang kawan!',
  abc_intro: 'Hu hu! Selamat datang ke Pengembaraan ABC! Saya Profesor Hoot. Jom main dengan huruf!',
  abc_menu: 'Sentuh taman huruf, belon, atau kelah Bun-Bun!',
  garden_intro: 'Ini Taman Huruf. Sentuh blok huruf untuk dengar bunyinya!',
  hunt_intro: 'Jom pecahkan belon! Dengar baik-baik.',
  hunt_prompt: 'Boleh cari huruf',
  hunt_lower: 'Boleh cari huruf kecil',
  feed_intro: 'Isi bakul kelah Bun-Bun! Tarik gambar yang bermula dengan bunyi itu.',
  feed_prompt: 'Yang mana bermula dengan',
  try_again: 'Hmm, bukan yang itu. Jom cuba bersama!',
  praise_1: 'Hebat!',
  praise_2: 'Kamu berjaya!',
  praise_3: 'Bagus sekali!',
  praise_4: 'Syabas, penjelajah!',
  praise_5: 'Pandai mendengar!',
  praise_6: 'Kamu bintang huruf!',
  round_done: 'Hore! Kamu sudah habis! Ini bintang berkilat untuk kamu!',
  sticker: 'Kamu dapat pelekat baru!',
  all_letters: 'Wah! Kamu jumpa kesemua dua puluh enam huruf!',
  coming_soon: 'Dunia ini sedang dibina. Jom main di Pengembaraan ABC!',
  rescue_go: 'Jom ke Bandar Wira Penyelamat!',
  break_time: 'Seronoknya bermain hari ini! Masa untuk berehat. Minta orang dewasa jika mahu terus bermain.',
  back_home: 'Kembali ke peta dunia!',
  hoot_hello: 'Hu hu! Huruf sangat seronok!',
  bun_yum: 'Sedapnya! Terima kasih, kawan!',
  duck_hello: 'Kuek kuek! Hai!',
  drag_hint: 'Tarik kepada Bun-Bun!',
  garden_more: 'Sentuh blok huruf yang lain!',
  choose_game: 'Nak main apa lagi?',
};

for (const l of LETTERS) {
  const U = l.upper;
  EN[`letter_${U}`] = `${U}.`;
  EN[`word_${U}`] = `${l.word[0].toUpperCase()}${l.word.slice(1)}!`;
  EN[`phonic_${U}`] = `${U}! ${l.word}!`;
  MS[`letter_${U}`] = `${U}.`;
  MS[`word_${U}`] = `${MS_WORDS[l.word] ?? l.word}!`;
  MS[`phonic_${U}`] = `${U}! ${U} untuk ${l.word}. ${MS_WORDS[l.word] ?? l.word}!`;
}

Object.assign(EN, WORLD_LINES.en);
Object.assign(MS, WORLD_LINES.ms);
Object.assign(EN, TOWN_LINES.en);
Object.assign(MS, TOWN_LINES.ms);
Object.assign(EN, STUDIO_LINES.en);
Object.assign(MS, STUDIO_LINES.ms);

export const LINES = { en: EN, ms: MS };
export const PRAISE_KEYS = ['praise_1', 'praise_2', 'praise_3', 'praise_4', 'praise_5', 'praise_6'];
