/**
 * Narration for Little Town, the role-play world: Pet Doctor, Brush Teeth,
 * Bake a Cake and Bedtime. Merged into LINES (lines.ts); every key has a
 * recorded clip in public/voice/<lang>/.
 */
export const TOWN_LINES: { en: Record<string, string>; ms: Record<string, string> } = {
  en: {
    town_intro: 'Welcome to Little Town! Everyone here helps each other.',
    town_menu: 'Where shall we help today? Tap a place!',
    vet_intro: "Our animal friends feel poorly. Let's be kind doctors!",
    vet_hot: 'This friend feels hot. Find the thermometer.',
    vet_knee: 'Ouch, a sore knee! Find the plaster.',
    vet_cough: 'Cough, cough! Find the medicine.',
    vet_better: 'All better! Thank you, doctor!',
    teeth_intro: 'Time to brush teeth! Rub the toothbrush on the sugar bugs.',
    teeth_rinse: 'Now rinse with water. Tap the cup!',
    teeth_done: 'Sparkly clean teeth!',
    bake_intro: "Let's bake a cake together!",
    bake_flour: 'Add the flour.',
    bake_egg: 'Add the eggs.',
    bake_milk: 'Add the milk.',
    bake_stir: 'Stir, stir, stir! Tap the bowl.',
    bake_oven: 'Into the oven! Tap the oven.',
    bake_berries: "Put strawberries on the cake. Let's count!",
    bake_done: 'Yummy! What a beautiful cake!',
    bed_intro: "It's getting dark. Let's get ready for bed!",
    bed_bath: 'First, a warm bath. Tap the bathtub.',
    bed_pjs: 'Now put on your pyjamas.',
    bed_teeth: 'Brush your teeth.',
    bed_book: 'Story time! Tap the book.',
    bed_lamp: 'Lights off. Tap the lamp.',
    bed_done: 'Good night, sleep tight!',
  },
  ms: {
    town_intro: 'Selamat datang ke Pekan Kecil! Semua orang di sini saling membantu.',
    town_menu: 'Kita nak tolong di mana hari ini? Tekan satu tempat!',
    vet_intro: 'Kawan haiwan kita tak sihat. Jom jadi doktor yang baik hati!',
    vet_hot: 'Kawan ini rasa panas. Cari termometer.',
    vet_knee: 'Aduh, lututnya luka! Cari plaster.',
    vet_cough: 'Uhuk, uhuk! Cari ubat.',
    vet_better: 'Dah sihat! Terima kasih, doktor!',
    teeth_intro: 'Masa untuk gosok gigi! Gosok berus gigi pada kuman gula.',
    teeth_rinse: 'Sekarang kumur dengan air. Tekan cawan!',
    teeth_done: 'Gigi bersih berkilat!',
    bake_intro: 'Jom buat kek bersama!',
    bake_flour: 'Masukkan tepung.',
    bake_egg: 'Masukkan telur.',
    bake_milk: 'Masukkan susu.',
    bake_stir: 'Kacau, kacau, kacau! Tekan mangkuk.',
    bake_oven: 'Masuk ke dalam ketuhar! Tekan ketuhar.',
    bake_berries: 'Letak strawberi atas kek. Jom kira!',
    bake_done: 'Sedapnya! Cantiknya kek ini!',
    bed_intro: 'Hari dah gelap. Jom bersiap untuk tidur!',
    bed_bath: 'Mula-mula, mandi air suam. Tekan tab mandi.',
    bed_pjs: 'Sekarang pakai baju tidur.',
    bed_teeth: 'Gosok gigi.',
    bed_book: 'Masa bercerita! Tekan buku.',
    bed_lamp: 'Tutup lampu. Tekan lampu.',
    bed_done: 'Selamat malam, tidur lena!',
  },
};

/**
 * Lines still waiting for a studio recording (ElevenLabs credits ran out).
 * Until recorded, the device voice reads them. Empty this list once the
 * clips are in public/voice/<lang>/.
 */
export const PENDING_RECORDING: Record<'en' | 'ms', string[]> = {
  en: [],
  ms: [],
};
