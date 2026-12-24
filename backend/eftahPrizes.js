// ─── ኤፍታህ ኦንላይን ዕፃ — ኣብ መቐለ: the 40 prizes ─────────────────────────────
const GROUPS = [
  { from: 1, to: 1, title: 'ኣብ መቐለ፣ ኣብ 140 ካሬ ዝዓረፈ G+2', value: 'G+2 house in Mekelle, 140 m²', image: '/prizes/house1.jpg' },
  { from: 2, to: 2, title: 'ኣብ መቐለ፣ ኣብ 140 ካሬ ዝዓረፈ ቪላ', value: 'Villa in Mekelle, 140 m²', image: '/prizes/villa2.jpg' },
  { from: 3, to: 3, title: 'BYD Yuan Up', value: 'BYD Yuan Up', image: '/prizes/yuan.jpg' },
  { from: 4, to: 4, title: 'BYD Seagull', value: 'BYD Seagull', image: '/prizes/seagull.jpg' },
  { from: 5, to: 5, title: 'BYD Seagull', value: 'BYD Seagull', image: '/prizes/seagull_f.jpg' },
  { from: 6, to: 10, title: 'M J Motor ናይ ስራሕ መኪና', value: 'M J Motor work car', image: '/prizes/mjcar.jpg' },
  { from: 11, to: 15, title: 'ኤሌክትሪክ ባጃጅ (ሳፊ)', value: 'Electric Bajaj (Safi)', image: '/prizes/bajaj.jpg' },
  { from: 16, to: 20, title: 'RTR ሞተር ሳይክል', value: 'RTR motorcycle', image: '/prizes/rtr.jpg' },
  { from: 21, to: 40, title: 'ኤሌክትሪክ ሞተር ሳይክል (ዶዶይ)', value: 'Electric motorbike (Dodai)', image: '/prizes/dodai.jpg' }
];

function mekelleRewards() {
  const out = [];
  for (const g of GROUPS) {
    for (let r = g.from; r <= g.to; r++) {
      out.push({ rank: r, tier: `${r}ይ ሽልማት`, title: g.title, reward_value: g.value, image: g.image });
    }
  }
  return out;
}

const MEKELLE_DRAW = {
  title: 'ኤፍታህ ኦንላይን ዕፃ — ኣብ መቐለ',
  description: 'ኣብ መቐለ 40 ሽልማታት፦ G+2 ገዛ፣ ቪላ፣ BYD Yuan Up፣ 2 BYD Seagull፣ 5 M J Motor ናይ ስራሕ መኪና፣ 5 ኤሌክትሪክ ባጃጅ (ሳፊ)፣ 5 RTR ሞተር ሳይክል ከምኡ’ውን 20 ኤሌክትሪክ ሞተር ሳይክል (ዶዶይ)። ዕፃ ብኮምፒተራይዝድ ሲስተም ይወፅእ። ሰናይ ዕድል ንዝቖረፀ!',
  category: 'real_estate',
  media_urls: GROUPS.map(g => g.image).filter((v, i, a) => a.indexOf(v) === i)
};

module.exports = { GROUPS, mekelleRewards, MEKELLE_DRAW };
