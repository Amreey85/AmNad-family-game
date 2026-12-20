/**
 * Narration for Number Kingdom, Animal Safari and Letter Lane. Merged into
 * LINES (lines.ts). Every key has a recorded clip in public/voice/<lang>/.
 */

export const NUMBER_WORDS = {
  en: ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'],
  ms: ['Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Lapan', 'Sembilan', 'Sepuluh', 'Sebelas', 'Dua belas', 'Tiga belas', 'Empat belas', 'Lima belas', 'Enam belas', 'Tujuh belas', 'Lapan belas', 'Sembilan belas', 'Dua puluh'],
};

export type ShapeId = 'circle' | 'square' | 'triangle' | 'star' | 'heart';
export const SHAPE_WORDS: Record<ShapeId, { en: string; ms: string }> = {
  circle: { en: 'Circle', ms: 'Bulatan' },
  square: { en: 'Square', ms: 'Segi empat sama' },
  triangle: { en: 'Triangle', ms: 'Segi tiga' },
  star: { en: 'Star', ms: 'Bintang' },
  heart: { en: 'Heart', ms: 'Hati' },
};

export type ColourId = 'red' | 'blue' | 'yellow' | 'green' | 'purple' | 'orange' | 'pink';
export const COLOUR_WORDS: Record<ColourId, { en: string; ms: string; hex: string }> = {
  red: { en: 'Red', ms: 'Merah', hex: '#FF4D5E' },
  blue: { en: 'Blue', ms: 'Biru', hex: '#3A86FF' },
  yellow: { en: 'Yellow', ms: 'Kuning', hex: '#FFCC1F' },
  green: { en: 'Green', ms: 'Hijau', hex: '#2EC27E' },
  purple: { en: 'Purple', ms: 'Ungu', hex: '#9B5DE5' },
  orange: { en: 'Orange', ms: 'Oren', hex: '#FF8A1F' },
  pink: { en: 'Pink', ms: 'Merah jambu', hex: '#FF7EB6' },
};

export type AnimalId = 'lion' | 'elephant' | 'giraffe' | 'zebra' | 'monkey' | 'hippo' | 'parrot' | 'frog';
export const ANIMAL_IDS: AnimalId[] = ['lion', 'elephant', 'giraffe', 'zebra', 'monkey', 'hippo', 'parrot', 'frog'];
export const ANIMAL_WORDS: Record<AnimalId, { en: string; ms: string }> = {
  lion: { en: 'Lion', ms: 'Singa' },
  elephant: { en: 'Elephant', ms: 'Gajah' },
  giraffe: { en: 'Giraffe', ms: 'Zirafah' },
  zebra: { en: 'Zebra', ms: 'Zebra' },
  monkey: { en: 'Monkey', ms: 'Monyet' },
  hippo: { en: 'Hippo', ms: 'Badak air' },
  parrot: { en: 'Parrot', ms: 'Burung kakak tua' },
  frog: { en: 'Frog', ms: 'Katak' },
};

const EN: Record<string, string> = {
  numbers_intro: "Welcome to Number Kingdom! I'm Momo the little dragon. Let's count together!",
  numbers_menu: 'Tap the cupcakes, the shapes, or the bubbles!',
  count_intro: 'Momo is hungry! Tap the cupcakes to put them on the plate.',
  count_more: 'Keep going! Tap another cupcake.',
  momo_yum: 'Yum yum! Thank you!',
  momo_hello: 'Hello! I love counting!',
  shapes_intro: "Let's play shape sort! Put each shape into its matching hole.",
  shapes_hint: 'Find the hole with the same shape!',
  pop_intro: 'Bubble time! Listen, then pop the right number.',
  pop_prompt: 'Pop the number',
  safari_intro: "Welcome to Animal Safari! I'm Tumbo the elephant. Let's meet my animal friends!",
  safari_menu: 'Tap animal friends, the sounds game, or peek-a-boo!',
  hello_intro: 'Tap an animal to say hello!',
  sounds_intro: 'Listen carefully! Who makes that sound?',
  sounds_prompt: 'Who says this?',
  hide_intro: 'The animals are playing peek-a-boo! Can you find them?',
  hide_prompt: 'Where is the',
  animal_new: 'You made a new animal friend!',
  all_animals: 'Wow! You met all the animals!',
  tumbo_hello: 'Hello, friend! Toot toot!',
  peek_found: 'Peek-a-boo! There you are!',
  lane_intro: "Welcome to Letter Lane! Let's run and catch the letters!",
  lane_prompt: 'Catch the letter',
  lane_hint: 'Tap left or right to change lanes!',
  lane_miss: "Whoops! Let's catch the next one.",
  trace_intro: "Let's write letters! Put your finger on the green dot and follow the arrow.",
  trace_big: 'Trace the big letter.',
  trace_small: 'Now the small letter.',
  trace_help: 'Follow the shiny star with your finger.',
  trace_done: 'Beautiful writing!',
  coming_soon: "This world is still being built. Let's play somewhere else!",
};

const MS: Record<string, string> = {
  numbers_intro: 'Selamat datang ke Kerajaan Nombor! Saya Momo si naga kecil. Jom mengira bersama!',
  numbers_menu: 'Sentuh kek cawan, bentuk, atau buih!',
  count_intro: 'Momo lapar! Sentuh kek cawan untuk letak di atas pinggan.',
  count_more: 'Teruskan! Sentuh satu lagi kek cawan.',
  momo_yum: 'Sedapnya! Terima kasih!',
  momo_hello: 'Hai! Saya suka mengira!',
  shapes_intro: 'Jom susun bentuk! Masukkan setiap bentuk ke dalam lubang yang sama.',
  shapes_hint: 'Cari lubang yang sama bentuknya!',
  pop_intro: 'Masa buih! Dengar, kemudian pecahkan nombor yang betul.',
  pop_prompt: 'Pecahkan nombor',
  safari_intro: 'Selamat datang ke Safari Haiwan! Saya Tumbo si gajah. Jom berkenalan dengan kawan-kawan haiwan saya!',
  safari_menu: 'Sentuh kawan haiwan, permainan bunyi, atau main cak-cak!',
  hello_intro: 'Sentuh seekor haiwan untuk berkata hai!',
  sounds_intro: 'Dengar baik-baik! Siapa yang buat bunyi itu?',
  sounds_prompt: 'Siapa yang berbunyi begini?',
  hide_intro: 'Haiwan sedang main cak-cak! Boleh kamu cari mereka?',
  hide_prompt: 'Di mana',
  animal_new: 'Kamu dapat kawan haiwan baru!',
  all_animals: 'Wah! Kamu sudah berkenalan dengan semua haiwan!',
  tumbo_hello: 'Hai, kawan! Tut tut!',
  peek_found: 'Cak! Jumpa pun kamu!',
  lane_intro: 'Selamat datang ke Lorong Huruf! Jom lari dan tangkap huruf!',
  lane_prompt: 'Tangkap huruf',
  lane_hint: 'Sentuh kiri atau kanan untuk tukar lorong!',
  lane_miss: 'Alamak! Jom tangkap yang seterusnya.',
  trace_intro: 'Jom tulis huruf! Letak jari pada titik hijau dan ikut anak panah.',
  trace_big: 'Surih huruf besar.',
  trace_small: 'Sekarang huruf kecil pula.',
  trace_help: 'Ikut bintang berkilat dengan jari kamu.',
  trace_done: 'Cantiknya tulisan kamu!',
  coming_soon: 'Dunia ini sedang dibina. Jom main di tempat lain!',
};

for (let n = 2; n <= 10; n++) {
  EN[`count_${n}`] = `Can you give Momo ${NUMBER_WORDS.en[n - 1].toLowerCase()} cupcakes?`;
  MS[`count_${n}`] = `Boleh beri Momo ${NUMBER_WORDS.ms[n - 1].toLowerCase()} kek cawan?`;
}
NUMBER_WORDS.en.forEach((w, i) => (EN[`num_${i + 1}`] = `${w}!`));
NUMBER_WORDS.ms.forEach((w, i) => (MS[`num_${i + 1}`] = `${w}!`));
for (const [k, v] of Object.entries(SHAPE_WORDS)) {
  EN[`shape_${k}`] = `${v.en}!`;
  MS[`shape_${k}`] = `${v.ms}!`;
}
for (const [k, v] of Object.entries(COLOUR_WORDS)) {
  EN[`col_${k}`] = `${v.en}!`;
  MS[`col_${k}`] = `${v.ms}!`;
}
for (const [k, v] of Object.entries(ANIMAL_WORDS)) {
  EN[`animal_${k}`] = `${v.en}!`;
  MS[`animal_${k}`] = `${v.ms}!`;
}

export const WORLD_LINES = { en: EN, ms: MS };

/** Animal calls: recorded sound effects in public/sfx/animals/<id>.mp3 (same in both languages). */
export const animalSoundUrl = (id: AnimalId): string => `./sfx/animals/${id}.mp3`;
