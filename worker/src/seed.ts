// Demo venue used by the public demo and the video. Prices are in Pi.
import type { DB } from './db';

type L = Record<'en' | 'es' | 'vi' | 'zh' | 'ko', string>;
interface SeedDish { id: string; section: string; name: L; desc: L; price: number; allergens: string[]; traces?: string[]; tags?: string[] }

export const DEMO_SLUG = 'lumen-kitchen';
export const DEMO_ID = 'r_demo_lumen';

export const DEMO_DISHES: SeedDish[] = [
  { id: 'd_bravas', section: 'Small plates', price: 6,
    name: { en: 'Patatas bravas', es: 'Patatas bravas', vi: 'Khoai tây bravas', zh: '辣酱炸土豆', ko: '파타타스 브라바스' },
    desc: { en: 'Crispy potatoes, smoky tomato sauce, garlic aioli.', es: 'Patatas crujientes, salsa de tomate ahumada, alioli.', vi: 'Khoai tây giòn, sốt cà chua xông khói, sốt tỏi aioli.', zh: '香脆土豆，烟熏番茄酱，蒜泥蛋黄酱。', ko: '바삭한 감자, 스모키 토마토 소스, 마늘 아이올리.' },
    allergens: ['eggs'], traces: ['gluten'], tags: ['vegetarian'] },
  { id: 'd_gambas', section: 'Small plates', price: 11,
    name: { en: 'Garlic prawns', es: 'Gambas al ajillo', vi: 'Tôm xào tỏi', zh: '蒜香虾', ko: '마늘 새우' },
    desc: { en: 'Prawns sizzled in olive oil, garlic and chilli. Bread on the side.', es: 'Gambas en aceite de oliva, ajo y guindilla. Con pan.', vi: 'Tôm xèo xèo trong dầu ô liu, tỏi và ớt. Kèm bánh mì.', zh: '橄榄油、蒜和辣椒爆香的虾，配面包。', ko: '올리브유, 마늘, 고추에 지글지글 익힌 새우. 빵 곁들임.' },
    allergens: ['crustaceans', 'gluten'], tags: ['spicy'] },
  { id: 'd_summer', section: 'Small plates', price: 7,
    name: { en: 'Fresh summer rolls', es: 'Rollitos frescos', vi: 'Gỏi cuốn', zh: '越南春卷', ko: '월남쌈' },
    desc: { en: 'Rice paper, herbs, tofu, peanut dip.', es: 'Papel de arroz, hierbas, tofu, salsa de cacahuete.', vi: 'Bánh tráng, rau thơm, đậu phụ, chấm sốt đậu phộng.', zh: '米纸、香草、豆腐，配花生酱。', ko: '라이스페이퍼, 허브, 두부, 땅콩 소스.' },
    allergens: ['peanuts', 'soy'], traces: ['sesame'], tags: ['vegan'] },
  { id: 'd_pho', section: 'Bowls', price: 13,
    name: { en: 'Beef pho', es: 'Pho de ternera', vi: 'Phở bò', zh: '越南牛肉河粉', ko: '소고기 쌀국수' },
    desc: { en: 'Slow beef broth, rice noodles, herbs, lime.', es: 'Caldo de ternera lento, fideos de arroz, hierbas, lima.', vi: 'Nước dùng bò ninh lâu, bánh phở, rau thơm, chanh.', zh: '慢炖牛骨汤、米粉、香草、青柠。', ko: '오래 끓인 소고기 육수, 쌀국수, 허브, 라임.' },
    allergens: ['fish', 'celery'], tags: [] },
  { id: 'd_bibim', section: 'Bowls', price: 12,
    name: { en: 'Bibimbap', es: 'Bibimbap', vi: 'Cơm trộn Hàn Quốc', zh: '韩式拌饭', ko: '비빔밥' },
    desc: { en: 'Rice, seasonal vegetables, fried egg, gochujang.', es: 'Arroz, verduras de temporada, huevo frito, gochujang.', vi: 'Cơm, rau theo mùa, trứng ốp la, tương ớt gochujang.', zh: '米饭、时令蔬菜、煎蛋、韩式辣酱。', ko: '밥, 제철 채소, 달걀프라이, 고추장.' },
    allergens: ['eggs', 'soy', 'sesame', 'gluten'], tags: ['vegetarian', 'spicy'] },
  { id: 'd_curry', section: 'Bowls', price: 12,
    name: { en: 'Green coconut curry', es: 'Curry verde de coco', vi: 'Cà ri xanh nước cốt dừa', zh: '椰香绿咖喱', ko: '그린 코코넛 커리' },
    desc: { en: 'Vegetables and tofu in coconut green curry, jasmine rice.', es: 'Verduras y tofu en curry verde de coco, arroz jazmín.', vi: 'Rau và đậu phụ trong cà ri xanh nước cốt dừa, cơm lài.', zh: '蔬菜豆腐椰浆绿咖喱，配茉莉香米。', ko: '코코넛 그린 커리에 채소와 두부, 재스민 라이스.' },
    allergens: ['soy'], traces: ['nuts'], tags: ['vegan', 'spicy'] },
  { id: 'd_pizza', section: 'Mains', price: 10,
    name: { en: 'Margherita pizza', es: 'Pizza margarita', vi: 'Pizza Margherita', zh: '玛格丽特披萨', ko: '마르게리타 피자' },
    desc: { en: 'Tomato, mozzarella, basil. Wood-fired.', es: 'Tomate, mozzarella, albahaca. Horno de leña.', vi: 'Cà chua, phô mai mozzarella, húng quế. Nướng lò củi.', zh: '番茄、马苏里拉、罗勒，柴火烤制。', ko: '토마토, 모차렐라, 바질. 화덕 구이.' },
    allergens: ['gluten', 'milk'], tags: ['vegetarian'] },
  { id: 'd_salmon', section: 'Mains', price: 16,
    name: { en: 'Grilled salmon', es: 'Salmón a la plancha', vi: 'Cá hồi nướng', zh: '香煎三文鱼', ko: '연어 구이' },
    desc: { en: 'Salmon, lemon butter, greens, mustard dressing.', es: 'Salmón, mantequilla de limón, verdes, aliño de mostaza.', vi: 'Cá hồi, bơ chanh, rau xanh, sốt mù tạt.', zh: '三文鱼、柠檬黄油、蔬菜、芥末酱汁。', ko: '연어, 레몬 버터, 채소, 머스터드 드레싱.' },
    allergens: ['fish', 'milk', 'mustard'], tags: [] },
  { id: 'd_sticky', section: 'Desserts', price: 6,
    name: { en: 'Mango sticky rice', es: 'Arroz glutinoso con mango', vi: 'Xôi xoài', zh: '芒果糯米饭', ko: '망고 찹쌀밥' },
    desc: { en: 'Sweet coconut sticky rice, ripe mango, toasted sesame.', es: 'Arroz glutinoso de coco, mango maduro, sésamo tostado.', vi: 'Xôi nước cốt dừa, xoài chín, mè rang.', zh: '椰香糯米、熟芒果、烤芝麻。', ko: '달콤한 코코넛 찹쌀밥, 잘 익은 망고, 볶은 참깨.' },
    allergens: ['sesame'], tags: ['vegan'] },
  { id: 'd_tiramisu', section: 'Desserts', price: 7,
    name: { en: 'Tiramisu', es: 'Tiramisú', vi: 'Tiramisu', zh: '提拉米苏', ko: '티라미수' },
    desc: { en: 'Mascarpone, espresso, cocoa, a splash of marsala.', es: 'Mascarpone, espresso, cacao, un toque de marsala.', vi: 'Mascarpone, espresso, cacao, chút rượu marsala.', zh: '马斯卡彭、浓缩咖啡、可可，少许马沙拉酒。', ko: '마스카포네, 에스프레소, 코코아, 마르살라 와인 약간.' },
    allergens: ['eggs', 'milk', 'gluten', 'sulphites'], tags: ['vegetarian', 'alcohol'] },
  { id: 'd_lemonade', section: 'Drinks', price: 3,
    name: { en: 'Lemongrass lemonade', es: 'Limonada de hierba limón', vi: 'Nước chanh sả', zh: '香茅柠檬水', ko: '레몬그라스 레모네이드' },
    desc: { en: 'House-made, lightly sweet.', es: 'Casera, poco dulce.', vi: 'Tự làm, ngọt nhẹ.', zh: '自制，微甜。', ko: '수제, 은은한 단맛.' },
    allergens: [], tags: ['vegan'] },
  { id: 'd_beer', section: 'Drinks', price: 4,
    name: { en: 'Craft lager', es: 'Cerveza artesana', vi: 'Bia thủ công', zh: '精酿拉格', ko: '수제 라거' },
    desc: { en: 'Local brewery, 330 ml.', es: 'Cervecería local, 330 ml.', vi: 'Nhà máy bia địa phương, 330 ml.', zh: '本地酒厂，330毫升。', ko: '로컬 브루어리, 330ml.' },
    allergens: ['gluten'], tags: ['vegan', 'alcohol'] },
];

export async function seedDemo(db: DB): Promise<void> {
  const exists = await db.first('SELECT id FROM restaurants WHERE id=?', DEMO_ID);
  if (exists) return;
  await db.run(
    'INSERT INTO restaurants(id,slug,name,tagline,owner_uid,tables_count,demo,created_at) VALUES(?,?,?,?,?,?,?,?)',
    DEMO_ID, DEMO_SLUG, 'Lumen Kitchen', 'Tapas, pho and bowls. Demo venue.', 'demo-owner', 12, 1, Date.now(),
  );
  let i = 0;
  for (const d of DEMO_DISHES) {
    await db.run(
      'INSERT INTO dishes(id,restaurant_id,section,name,description,price_milli,allergens,traces,tags,available,sort) VALUES(?,?,?,?,?,?,?,?,?,1,?)',
      d.id, DEMO_ID, d.section, JSON.stringify(d.name), JSON.stringify(d.desc), d.price * 1000,
      JSON.stringify(d.allergens), JSON.stringify(d.traces ?? []), JSON.stringify(d.tags ?? []), i++,
    );
  }
}
