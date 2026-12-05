// SpoilSpecter: static data.
// Shelf life is estimated from the food's CATEGORY and where it's STORED (fridge / freezer / pantry),
// approximating USDA FoodKeeper guidance. A food only lists a number when it differs from its category.
// opened: days it keeps in the fridge once opened (null = opening doesn't apply, e.g. fresh produce).
// risk: "high" = raw meat, fish, leftovers: follow the date, don't judge by smell (food safety).
// mould: "cut" = firm food where you can cut 2.5 cm around a small mould spot (USDA).
// co2: kg CO2e per kg of food, rounded from Our World in Data (Poore & Nemecek 2018).
// 0 days = doesn't keep there (e.g. milk in the pantry, lettuce in the freezer).

const CATEGORIES = {
  dairy:   { label: "Dairy",            icon: "milk",        zone: "top",     fridge: 7,   freezer: 90,  pantry: 0,   opened: 5,    co2: 3.2 },
  eggs:    { label: "Eggs",             icon: "egg",         zone: "top",     fridge: 21,  freezer: 120, pantry: 0,   opened: null, co2: 4.7 },
  meat:    { label: "Meat and poultry", icon: "drumstick",   zone: "middle",  fridge: 2,   freezer: 120, pantry: 0,   opened: 2,    co2: 12,  risk: "high" },
  seafood: { label: "Fish and seafood", icon: "fish",        zone: "middle",  fridge: 2,   freezer: 90,  pantry: 0,   opened: 2,    co2: 14,  risk: "high" },
  cooked:  { label: "Leftovers",        icon: "cooking-pot", zone: "middle",  fridge: 4,   freezer: 90,  pantry: 0,   opened: null, co2: 3,   risk: "high" },
  veg:     { label: "Vegetables",       icon: "carrot",      zone: "crisper", fridge: 7,   freezer: 240, pantry: 0,   opened: null, co2: 0.5 },
  fruit:   { label: "Fruit",            icon: "apple",       zone: "crisper", fridge: 7,   freezer: 240, pantry: 2,   opened: null, co2: 1.05 },
  bakery:  { label: "Bread and bakery", icon: "wheat",       zone: "middle",  fridge: 7,   freezer: 90,  pantry: 4,   opened: null, co2: 1.6, store: "pantry" },
  drinks:  { label: "Drinks and juice", icon: "cup-soda",    zone: "top",     fridge: 10,  freezer: 240, pantry: 0,   opened: 7,    co2: 1.0 },
  jar:     { label: "Jars and sauces",  icon: "amphora",     zone: "top",     fridge: 365, freezer: 0,   pantry: 365, opened: 7,    co2: 2,   store: "pantry" },
  dry:     { label: "Dry goods",        icon: "package",     zone: "top",     fridge: 365, freezer: 0,   pantry: 365, opened: 180,  co2: 2,   store: "pantry" },
};

const FOODS = {
  milk:         { name: "Milk",           cat: "dairy",   icon: "milk",           kg: 1.0,  price: 4.5,  words: ["milk", "mlk"] },
  eggs:         { name: "Eggs",           cat: "eggs",    icon: "egg",            kg: 0.6,  price: 4.0,  words: ["egg", "eggs"] },
  yogurt:       { name: "Greek yogurt",   cat: "dairy",   icon: "ice-cream-bowl", fridge: 10, freezer: 60, opened: 7, co2: 3.5, kg: 0.75, price: 5.5, words: ["yogurt", "yoghurt", "ygrt"] },
  cheese:       { name: "Cheddar",        cat: "dairy",   icon: "cheese",         mould: "cut", fridge: 28, freezer: 180, opened: 21, co2: 24, kg: 0.4, price: 7.0, words: ["cheese", "cheddar", "chdr"] },
  butter:       { name: "Butter",         cat: "dairy",   icon: "cylinder",       fridge: 60, freezer: 270, pantry: 2, opened: 30, co2: 12, kg: 0.45, price: 5.0, words: ["butter"] },
  juice:        { name: "Orange juice",   cat: "drinks",  icon: "cup-soda",       fridge: 7, kg: 1.0, price: 4.0, words: ["juice", "oj"] },
  chicken:      { name: "Chicken breast", cat: "meat",    icon: "drumstick",      freezer: 270, co2: 10, kg: 0.9, price: 12.5, words: ["chicken", "chkn"] },
  beef:         { name: "Ground beef",    cat: "meat",    icon: "beef",           co2: 60, kg: 0.5, price: 8.0, words: ["beef", "steak"] },
  salmon:       { name: "Salmon",         cat: "seafood", icon: "fish",           kg: 0.4, price: 14.0, words: ["salmon", "fish"] },
  bacon:        { name: "Bacon",          cat: "meat",    icon: "bacon",          fridge: 14, freezer: 30, opened: 7, kg: 0.4, price: 7.0, words: ["bacon"] },
  shrimp:       { name: "Shrimp",         cat: "seafood", icon: "shrimp",         freezer: 180, co2: 27, kg: 0.4, price: 11.0, words: ["shrimp", "prawn", "prawns"] },
  leftovers:    { name: "Leftovers",      cat: "cooked",  icon: "cooking-pot",    kg: 0.5, price: 6.0, words: ["leftover", "leftovers"] },
  pizza:        { name: "Leftover pizza", cat: "cooked",  icon: "pizza",          freezer: 60, co2: 4, kg: 0.4, price: 5.0, words: ["pizza"] },
  spinach:      { name: "Baby spinach",   cat: "veg",     icon: "leafy-green",    fridge: 5, freezer: 300, kg: 0.15, price: 4.0, words: ["spinach"] },
  lettuce:      { name: "Lettuce",        cat: "veg",     icon: "salad",          freezer: 0, kg: 0.5, price: 3.0, words: ["lettuce", "romaine"] },
  broccoli:     { name: "Broccoli",       cat: "veg",     icon: "broccoli",       fridge: 5, freezer: 365, kg: 0.5, price: 3.0, words: ["broccoli", "brocc"] },
  carrots:      { name: "Carrots",        cat: "veg",     icon: "carrot",         mould: "cut", fridge: 21, freezer: 365, pantry: 3, co2: 0.43, kg: 1.0, price: 2.0, words: ["carrot", "carrots"] },
  tomatoes:     { name: "Tomatoes",       cat: "veg",     icon: "vegan",          fridge: 5, freezer: 60, pantry: 5, co2: 2.1, store: "pantry", kg: 0.6, price: 4.0, words: ["tomato", "tomatoes", "tomatos"] },
  avocado:      { name: "Avocados",       cat: "fruit",   icon: "avocado",        fridge: 4, freezer: 120, pantry: 3, kg: 0.6, price: 5.0, words: ["avocado", "avocados"] },
  strawberries: { name: "Strawberries",   cat: "fruit",   icon: "cherry",         fridge: 3, pantry: 1, co2: 1.53, kg: 0.45, price: 5.0, words: ["strawberry", "strawberries"] },
  blueberries:  { name: "Blueberries",    cat: "fruit",   icon: "grape",          freezer: 300, pantry: 1, co2: 1.53, kg: 0.3, price: 5.0, words: ["blueberry", "blueberries"] },
  grapes:       { name: "Grapes",         cat: "fruit",   icon: "grape",          freezer: 300, co2: 1.53, kg: 0.5, price: 5.0, words: ["grape", "grapes"] },
  apples:       { name: "Apples",         cat: "fruit",   icon: "apple",          fridge: 30, pantry: 7, co2: 0.43, kg: 1.0, price: 5.0, words: ["apple", "apples"] },
  mushrooms:    { name: "Mushrooms",      cat: "veg",     icon: "umbrella",       fridge: 5, freezer: 300, kg: 0.25, price: 3.5, words: ["mushroom", "mushrooms"] },
  pepper:       { name: "Bell pepper",    cat: "veg",     icon: "sprout",         mould: "cut", kg: 0.3, price: 3.0, words: ["pepper", "peppers"] },
  cucumber:     { name: "Cucumber",       cat: "veg",     icon: "leaf",           freezer: 0, pantry: 2, kg: 0.3, price: 1.5, words: ["cucumber", "cucumbers"] },
  lemon:        { name: "Lemons",         cat: "fruit",   icon: "citrus",         fridge: 21, freezer: 120, pantry: 7, co2: 0.39, kg: 0.3, price: 2.5, words: ["lemon", "lemons"] },
  corn:         { name: "Corn",           cat: "veg",     icon: "popcorn",        fridge: 3, pantry: 1, kg: 0.5, price: 3.0, words: ["corn"] },
  bananas:      { name: "Bananas",        cat: "fruit",   icon: "banana",         fridge: 5, freezer: 90, pantry: 5, co2: 0.86, store: "pantry", kg: 1.0, price: 2.0, words: ["banana", "bananas"] },
  bread:        { name: "Bread",          cat: "bakery",  icon: "wheat",          pantry: 5, kg: 0.7, price: 4.0, words: ["bread", "loaf"] },
  tortillas:    { name: "Tortillas",      cat: "bakery",  icon: "sandwich",       fridge: 14, freezer: 180, pantry: 7, kg: 0.5, price: 3.5, words: ["tortilla", "tortillas", "wraps"] },
  potatoes:     { name: "Potatoes",       cat: "veg",     icon: "bean",           fridge: 30, freezer: 0, pantry: 30, co2: 0.46, store: "pantry", kg: 2.0, price: 4.0, words: ["potato", "potatoes"] },
  onion:        { name: "Onions",         cat: "veg",     icon: "circle-dot",     fridge: 30, pantry: 30, store: "pantry", kg: 1.0, price: 2.5, words: ["onion", "onions"] },
  garlic:       { name: "Garlic",         cat: "veg",     icon: "nut",            fridge: 60, freezer: 300, pantry: 60, store: "pantry", kg: 0.1, price: 1.0, words: ["garlic"] },
  salsa:        { name: "Salsa",          cat: "jar",     icon: "amphora",        opened: 14, freezer: 60, kg: 0.4, price: 4.5, words: ["salsa"] },
  pastasauce:   { name: "Pasta sauce",    cat: "jar",     icon: "soup",           opened: 5, freezer: 120, kg: 0.7, price: 3.5, words: ["marinara", "sauce"] },
};

// Fill every food's missing values from its category, so FOODS[key].fridge etc. always exist.
function resolveFood(f) {
  const c = CATEGORIES[f.cat] || CATEGORIES.dry;
  for (const k of ["icon", "zone", "fridge", "freezer", "pantry", "opened", "co2", "risk", "store"]) {
    if (f[k] === undefined) f[k] = c[k];
  }
  if (!f.store) f.store = "fridge";
  return f;
}
Object.values(FOODS).forEach(resolveFood);

const STORAGE = { fridge: "Fridge", freezer: "Freezer", pantry: "Pantry" };

// Days a food keeps, given where it's stored and whether it's been opened. 0 = doesn't keep there.
function shelfLife(key, storage, opened) {
  const f = FOODS[key];
  if (!f) return 7;
  if (storage === "freezer") return f.freezer;
  const base = f[storage] || 0;
  if (!opened || f.opened == null) return base;
  if (storage === "pantry") return 0;            // opened jars, milk, etc. belong in the fridge
  return Math.min(base, f.opened);
}
const canOpen = (key) => FOODS[key] && FOODS[key].opened != null;

const ZONES = [
  { id: "top",     label: "Top shelf",        hint: "Dairy and drinks" },
  { id: "middle",  label: "Middle shelf",     hint: "Meat, fish and leftovers" },
  { id: "crisper", label: "Crisper drawer",   hint: "Fruit and vegetables" },
  { id: "counter", label: "Counter and pantry", hint: "Stored outside the fridge" },
];

const QUICK_ADD = ["milk", "eggs", "bread", "bananas", "spinach", "chicken", "yogurt", "cheese",
                   "tomatoes", "apples", "strawberries", "broccoli", "avocado", "leftovers", "carrots", "mushrooms"];

// Receipt shorthand -> plain words. Used by the OCR parser before matching FOODS.
// Mapping to "" means "ignore this token" (descriptors, sizes, brands).
const ABBREV = {
  chkn: "chicken", chk: "chicken", chick: "chicken", brst: "", bnls: "", sknls: "",
  mlk: "milk", ygrt: "yogurt", yog: "yogurt", ygt: "yogurt", grk: "",
  strwbry: "strawberries", strwb: "strawberries", strawb: "strawberries", stwbry: "strawberries",
  blubry: "blueberries", bluebry: "blueberries",
  brd: "bread", whl: "", wht: "", ww: "",
  chdr: "cheddar", ched: "cheddar", chs: "cheese", blk: "", old: "", mild: "",
  brocc: "broccoli", broc: "broccoli", crowns: "",
  mushrm: "mushrooms", mush: "mushrooms", mshrm: "mushrooms",
  avo: "avocado", avos: "avocado", hass: "",
  tom: "tomatoes", toms: "tomatoes", tmto: "tomatoes", roma: "tomatoes",
  bnna: "bananas", ban: "bananas", bnn: "bananas",
  spin: "spinach", spnch: "spinach", baby: "",
  grnd: "", gr: "", bf: "beef", bef: "beef",
  slmn: "salmon", atl: "",
  potato: "potatoes", pot: "potatoes", russet: "potatoes",
  onn: "onions", yel: "",
  ltc: "lettuce", rom: "lettuce",
  crt: "carrots", carr: "carrots",
  cuc: "cucumber", cuke: "cucumber", engl: "",
  tort: "tortillas", lmn: "lemon",
  org: "", lg: "", sm: "", med: "", pk: "", ct: "", ea: "", clam: "", pln: "", plain: "", fr: "", frsh: "", fresh: "",
};

// Lines containing any of these words are labelled "Not food" on the review screen.
const NON_FOOD = ["tissue", "bthrm", "bathroom", "soap", "detergent", "towel", "towels", "shampoo", "bag", "bags",
                  "battery", "batteries", "foil", "napkin", "napkins", "toilet", "cleaner", "bleach", "sponge"];

// What a typical grocery receipt looks like. Used for "Use sample receipt" so the demo works offline.
const SAMPLE_RECEIPT = {
  store: "FRESHCO MARKET #214",
  lines: [
    { raw: "ORG BNLS CHKN BRST 0.9KG", key: "chicken",      price: 12.49 },
    { raw: "BABY SPINACH 142G",        key: "spinach",      price: 3.99 },
    { raw: "2% MLK 2L",                key: "milk",         price: 4.49 },
    { raw: "LG EGGS 12CT",             key: "eggs",         price: 3.97 },
    { raw: "STRWBRY 1LB CLAM",         key: "strawberries", price: 4.99 },
    { raw: "HASS AVO 4PK",             key: "avocado",      price: 4.99 },
    { raw: "GRK YGRT PLN 750G",        key: "yogurt",       price: 5.49 },
    { raw: "BTHRM TISSUE 12R",         key: null,           price: 8.99, note: "Not food" },
    { raw: "WHL WHT BRD 675G",         key: "bread",        price: 3.49 },
    { raw: "CHDR BLK OLD 400G",        key: "cheese",       price: 6.99 },
    { raw: "BROCC CROWNS",             key: "broccoli",     price: 2.87 },
    { raw: "MUSHRM WHT 227G",          key: "mushrooms",    price: 2.49 },
    { raw: "DISH SOAP LMN 740ML",      key: null,           price: 3.49, note: "Not food" },
  ],
};

// `uses` = items that can come from the fridge. `extras` = pantry staples you'd also need.
const RECIPES = [
  { id: "omelette", title: "Spinach and mushroom omelette", mins: 10, uses: ["eggs", "spinach", "mushrooms", "cheese"], extras: ["salt", "pepper"],
    steps: ["Slice the mushrooms and cook them in a hot pan for 3 minutes.", "Add the spinach and stir until it wilts.", "Pour in 3 beaten eggs and scatter the cheese on top.", "When the eggs are just set, fold and serve."] },
  { id: "stirfry", title: "Chicken and broccoli stir-fry", mins: 20, uses: ["chicken", "broccoli", "pepper", "mushrooms", "garlic", "onion"], extras: ["soy sauce", "rice"],
    steps: ["Start the rice.", "Slice the chicken thinly and sear it for 5 minutes.", "Add the vegetables and stir-fry for 4 minutes.", "Add garlic and a splash of soy sauce, then serve over rice."] },
  { id: "wrap", title: "Chicken and spinach wraps", mins: 15, uses: ["chicken", "spinach", "tortillas", "tomatoes", "cheese"], extras: ["mayo or hummus"],
    steps: ["Season and pan-fry the chicken for 6 minutes a side, then slice.", "Spread mayo or hummus on each tortilla.", "Fill with spinach, tomato, cheese and chicken.", "Roll tightly and toast seam-side down for 1 minute."] },
  { id: "chickensalad", title: "Chicken and avocado salad", mins: 20, uses: ["chicken", "avocado", "lettuce", "tomatoes", "cucumber", "lemon"], extras: ["olive oil"],
    steps: ["Cook the chicken and let it rest 5 minutes before slicing.", "Chop the lettuce, tomato, cucumber and avocado.", "Dress with lemon juice, olive oil and salt.", "Top with the chicken."] },
  { id: "soup", title: "Chicken noodle soup", mins: 35, uses: ["chicken", "carrots", "onion", "garlic"], extras: ["egg noodles", "chicken stock"],
    steps: ["Soften chopped onion, carrot and garlic in a pot for 5 minutes.", "Add the stock and the whole chicken breast and simmer for 15 minutes.", "Shred the chicken and return it to the pot.", "Add noodles and cook until tender."] },
  { id: "chickentray", title: "Chicken and vegetable traybake", mins: 40, uses: ["chicken", "potatoes", "carrots", "onion", "broccoli"], extras: ["olive oil", "dried herbs"],
    steps: ["Heat the oven to 200 °C.", "Chop the potatoes, carrots and onion and roast them for 15 minutes.", "Add the chicken and broccoli, season and roast 20 minutes more."] },
  { id: "quesadilla", title: "Chicken quesadillas", mins: 15, uses: ["tortillas", "cheese", "chicken", "pepper", "onion"], extras: ["salsa"],
    steps: ["Cook and slice the chicken, pepper and onion.", "Fill half of each tortilla with cheese and fillings, then fold.", "Pan-fry for 3 minutes a side until crisp.", "Cut into wedges and serve with salsa."] },
  { id: "smoothie", title: "Strawberry banana smoothie", mins: 5, uses: ["strawberries", "bananas", "yogurt", "milk"], extras: ["ice"],
    steps: ["Put everything in a blender.", "Blend for 45 seconds. Soft fruit blends best."] },
  { id: "avotoast", title: "Avocado toast with egg", mins: 10, uses: ["avocado", "bread", "eggs", "tomatoes", "lemon"], extras: ["chili flakes"],
    steps: ["Toast the bread.", "Mash the avocado with lemon juice and salt.", "Fry an egg.", "Spread, top with egg and sliced tomato."] },
  { id: "pasta", title: "Creamy spinach and mushroom pasta", mins: 20, uses: ["spinach", "mushrooms", "cheese", "milk", "garlic"], extras: ["pasta"],
    steps: ["Boil the pasta.", "Cook the garlic and mushrooms for 4 minutes.", "Add the milk and cheese and stir until smooth, then add the spinach.", "Toss with the drained pasta."] },
  { id: "friedrice", title: "Fried rice with leftovers", mins: 15, uses: ["leftovers", "eggs", "carrots", "broccoli", "pepper", "onion"], extras: ["cooked rice", "soy sauce"],
    steps: ["Fry the chopped vegetables for 4 minutes.", "Add the rice and leftovers and fry until hot.", "Push to one side and scramble 2 eggs.", "Mix everything with soy sauce."] },
  { id: "frenchtoast", title: "French toast with strawberries", mins: 15, uses: ["bread", "eggs", "milk", "strawberries", "butter"], extras: ["cinnamon", "maple syrup"],
    steps: ["Whisk the eggs, milk and cinnamon.", "Soak the bread. Day-old bread works best.", "Fry in butter for 2 minutes a side.", "Top with sliced strawberries and syrup."] },
  { id: "salmontray", title: "Salmon and vegetable traybake", mins: 30, uses: ["salmon", "broccoli", "tomatoes", "lemon", "potatoes"], extras: ["olive oil"],
    steps: ["Heat the oven to 200 °C.", "Roast the chopped potatoes for 15 minutes.", "Add the salmon, broccoli, tomatoes and lemon slices.", "Roast 12 minutes more."] },
  { id: "salmonbowl", title: "Salmon rice bowl", mins: 20, uses: ["salmon", "avocado", "cucumber", "carrots"], extras: ["rice", "soy sauce", "sesame seeds"],
    steps: ["Cook the rice.", "Pan-fry the salmon for 4 minutes a side, then flake it.", "Slice the avocado, cucumber and carrot.", "Build the bowls and finish with soy sauce and sesame."] },
  { id: "tacos", title: "Beef tacos", mins: 20, uses: ["beef", "tortillas", "lettuce", "tomatoes", "cheese", "onion"], extras: ["taco seasoning"],
    steps: ["Brown the beef with the chopped onion.", "Add the seasoning and a splash of water and simmer for 3 minutes.", "Warm the tortillas.", "Fill with beef, lettuce, tomato and cheese."] },
  { id: "frittata", title: "Vegetable frittata", mins: 25, uses: ["eggs", "pepper", "spinach", "mushrooms", "onion", "cheese", "potatoes"], extras: [],
    steps: ["Heat the grill.", "Fry the sliced potato and onion until soft, then add the other vegetables.", "Pour in 6 beaten eggs and cook gently for 5 minutes.", "Top with cheese and grill until set."] },
  { id: "risotto", title: "Mushroom risotto", mins: 35, uses: ["mushrooms", "onion", "garlic", "cheese", "butter"], extras: ["arborio rice", "stock"],
    steps: ["Soften the onion and garlic in butter.", "Add the rice and toast it for 1 minute.", "Add hot stock a ladle at a time, stirring, for 18 minutes.", "Stir in the fried mushrooms and cheese."] },
  { id: "berrysalad", title: "Strawberry and spinach salad", mins: 10, uses: ["spinach", "strawberries", "cheese", "lemon"], extras: ["walnuts", "olive oil"],
    steps: ["Slice the strawberries.", "Toss with the spinach and crumbled cheese.", "Dress with lemon juice and olive oil and top with walnuts."] },
  { id: "pancakes", title: "Banana oat pancakes", mins: 15, uses: ["bananas", "eggs", "milk", "blueberries"], extras: ["oats"],
    steps: ["Blend the bananas, eggs, a splash of milk and 1 cup of oats.", "Cook small pancakes for 2 minutes a side.", "Serve with blueberries."] },
  { id: "tomatopasta", title: "Fresh tomato pasta", mins: 20, uses: ["tomatoes", "garlic", "onion", "cheese"], extras: ["pasta", "olive oil"],
    steps: ["Boil the pasta.", "Cook the onion and garlic for 3 minutes.", "Add the chopped tomatoes and simmer for 8 minutes.", "Toss with the pasta and cheese."] },
  { id: "shrimppasta", title: "Garlic shrimp pasta", mins: 20, uses: ["shrimp", "garlic", "lemon", "spinach", "butter"], extras: ["pasta"],
    steps: ["Boil the pasta.", "Cook the garlic in butter, then add the shrimp for 3 minutes.", "Add the spinach and lemon juice.", "Toss with the pasta."] },
  { id: "breakfastsandwich", title: "Bacon and egg sandwich", mins: 10, uses: ["bacon", "eggs", "bread", "cheese", "tomatoes"], extras: [],
    steps: ["Fry the bacon until crisp.", "Fry an egg in the same pan.", "Toast the bread and stack it all with cheese and tomato."] },
  { id: "grilledcheese", title: "Grilled cheese and tomato", mins: 10, uses: ["bread", "cheese", "butter", "tomatoes"], extras: [],
    steps: ["Butter the outside of two slices.", "Fill with cheese and sliced tomato.", "Fry for 3 minutes a side until golden."] },
  { id: "parfait", title: "Berry yogurt bowl", mins: 5, uses: ["yogurt", "strawberries", "blueberries", "bananas"], extras: ["granola"],
    steps: ["Spoon the yogurt into a bowl.", "Top with the sliced fruit and granola."] },
  { id: "fruitsalad", title: "Fruit salad", mins: 10, uses: ["apples", "grapes", "strawberries", "blueberries", "bananas", "lemon"], extras: [],
    steps: ["Chop all the fruit.", "Toss with a squeeze of lemon so it doesn't brown."] },
  { id: "crumble", title: "Apple crumble", mins: 45, uses: ["apples", "butter"], extras: ["oats", "flour", "sugar", "cinnamon"],
    steps: ["Heat the oven to 180 °C.", "Slice the apples into a dish with cinnamon and sugar.", "Rub butter, flour, oats and sugar into crumbs and scatter on top.", "Bake for 35 minutes."] },
  { id: "bananabread", title: "Banana bread", mins: 60, uses: ["bananas", "eggs", "butter", "milk"], extras: ["flour", "sugar", "baking soda"],
    steps: ["Heat the oven to 175 °C.", "Mash the overripe bananas, then mix in the egg, melted butter and milk.", "Fold in the flour, sugar and baking soda.", "Bake for 55 minutes."] },
  { id: "salsa", title: "Corn and avocado salsa", mins: 10, uses: ["corn", "avocado", "tomatoes", "onion", "lemon"], extras: ["chips"],
    steps: ["Cut the corn off the cob.", "Dice the avocado, tomato and onion.", "Mix with lemon juice and salt."] },
];

// Distances are measured from here (straight line).
const HOME = { name: "Iroquois Ridge High School", address: "1123 Glenashton Dr, Oakville", lat: 43.48937, lng: -79.69884,
  photo: "photos/iroquois-ridge-hs.jpg", credit: "Photo: Whpq, CC BY-SA 4.0, via Wikimedia Commons",
  creditUrl: "https://commons.wikimedia.org/wiki/File:Iroquois_Ridge_High_School.jpg" };
const SPOT_RADIUS_KM = 5;

// Real food programs within 5 km of HOME. Sources: halton.cioc.ca / hipinfo.ca community directories,
// oakvillefoodbank.com, coordinates from OpenStreetMap. Hours change: always call before dropping off.
// Food banks mostly take packaged, non-perishable food; call ahead about fresh food.
// `map` = pre-rendered OpenStreetMap preview. Set `photo` to your own picture (e.g. "photos/oak-park.jpg") to show it instead.
const COMMUNITY_SPOTS = [
  { name: "Oak Park Neighbourhood Centre food bank", kind: "Food bank", icon: "store",
    address: "2200 Sawgrass Dr, Oakville", map: "photos/map-oak-park.png", photo: null, lat: 43.47971, lng: -79.71489,
    hours: "Call for drop-off times", phone: "905-257-6029" },
  { name: "Food for Life market at Oakville Town Hall", kind: "Community food program", icon: "users",
    address: "1225 Trafalgar Rd, Oakville", map: "photos/map-town-hall.png", photo: null, lat: 43.46734, lng: -79.68765,
    hours: "Wednesdays 12–1 pm", phone: "905-635-1106 ext 225" },
  { name: "Fare Share Food Bank", kind: "Food bank", icon: "store",
    address: "1097 North Service Rd E, Unit 1, Oakville", map: "photos/map-fare-share.png", photo: null, lat: 43.47146, lng: -79.67652,
    hours: "Mon 9:30 am–2 pm · Thu 2–6:45 pm", phone: "905-847-3988",
    note: "Some listings give 1240 Speers Rd instead. Call to confirm the address." },
  { name: "Churchill Neighbourhood Centre", kind: "Food pantry", icon: "users",
    address: "125 North Service Rd E, Oakville", map: "photos/map-churchill.png", photo: null, lat: 43.45678, lng: -79.68951,
    hours: "Call for drop-off times", phone: "905-257-6029" },
  { name: "Your building's notice board", kind: "Neighbours", icon: "house",
    hours: "Posts a note for people in your building" },
];

// Rough average emissions of wasted food (kg CO2e per kg of food).
const CO2_PER_KG = 2.5;

// ---------------------------------------------------------------- stores (price comparison)
// Nearest real branches to HOME, from OpenStreetMap. Target isn't listed: it has had no stores in Canada since 2015.
// `factor` and `pack` shape the DEMO price estimates; the links open each store's real search for that ingredient.
// Walmart, Metro and No Frills block automated checks, so their search links follow each store's usual URL format.
const STORES = [
  { id: "metro",    name: "Metro",     branch: "Metro, Glenada Crescent",            lat: 43.48367, lng: -79.69494, factor: 1.08,
    url: (q) => `https://www.metro.ca/en/online-grocery/search?filter=${encodeURIComponent(q)}`, how: "Order online or in store" },
  { id: "walmart",  name: "Walmart",   branch: "Walmart Supercentre, 234 Hays Blvd", lat: 43.48301, lng: -79.71833, factor: 0.94,
    url: (q) => `https://www.walmart.ca/en/search?q=${encodeURIComponent(q)}`, how: "Order online or in store" },
  { id: "nofrills", name: "No Frills", branch: "No Frills, Abbeywood Dr",            lat: 43.43160, lng: -79.72643, factor: 0.9,
    url: (q) => `https://www.nofrills.ca/en/search?search-bar=${encodeURIComponent(q)}`, how: "Order online or in store" },
  { id: "adonis",   name: "Adonis",    branch: "Marché Adonis, 1240 Eglinton Ave W, Mississauga", lat: 43.57966, lng: -79.68170, factor: 0.95, produce: 0.82,
    url: () => "https://www.groupeadonis.ca/en", how: "In store only", offline: true },
  { id: "costco",   name: "Costco",    branch: "Costco Wholesale, Oakville",          lat: 43.39667, lng: -79.74967, factor: 0.78, pack: 2.5,
    url: (q) => `https://www.costco.ca/s?keyword=${encodeURIComponent(q)}`, how: "Bulk pack · membership needed" },
];

// Pantry extras that recipes list as "also need". Typical pack price in CAD.
const EXTRA_PRICES = {
  "soy sauce": 3.49, "rice": 4.99, "cooked rice": 4.99, "arborio rice": 5.99, "pasta": 2.49, "egg noodles": 2.99,
  "olive oil": 9.99, "flour": 4.49, "sugar": 3.99, "oats": 4.29, "granola": 5.49, "cinnamon": 3.29, "baking soda": 1.99,
  "maple syrup": 8.99, "sesame seeds": 3.49, "walnuts": 7.99, "chicken stock": 3.29, "stock": 3.29, "taco seasoning": 1.49,
  "mayo or hummus": 4.49, "chili flakes": 2.99, "dried herbs": 2.99, "salsa": 4.49, "chips": 3.99,
};
const SKIP_EXTRAS = ["salt", "pepper", "ice"];

// ---------------------------------------------------------------- SpoilSpecter Plus (DEMO subscription)
// No payment is taken and the coupons are not real offers: store names show how partnerships could work.
const TIERS = [
  { id: "free",   name: "Free",          price: 0,    coupons: 0, perks: ["Fridge tracking, recipes and weekly plans", "Buying patterns and price comparison", "Night mode and fridge view"] },
  { id: "plus",   name: "Specter Plus",  price: 3.99, coupons: 4, perks: ["4 grocery coupons every month", "Coupons applied automatically when you compare prices", "A bonus coupon each month you rescue 5 kg of food"] },
  { id: "family", name: "Household",     price: 6.99, coupons: 8, perks: ["8 grocery coupons every month", "Everything in Specter Plus", "Double bonus coupons for rescuing food"] },
];
// Coupon category for a food: what kind of aisle it's in.
const COUPON_CAT = { veg: "produce", fruit: "produce", dairy: "dairy", eggs: "dairy", meat: "meat", seafood: "meat", bakery: "bakery",
                     jar: "pantry", dry: "pantry", drinks: "pantry", cooked: "pantry" };
const COUPON_CATALOG = [
  { store: "walmart",  cat: "produce", kind: "amount",  value: 1,    title: "$1 off fresh fruit and vegetables" },
  { store: "metro",    cat: "dairy",   kind: "percent", value: 15,   title: "15% off dairy and eggs" },
  { store: "costco",   cat: "meat",    kind: "amount",  value: 3,    title: "$3 off meat and fish" },
  { store: "nofrills", cat: "any",     kind: "amount",  value: 2,    title: "$2 off any grocery item over $5" },
  { store: "adonis",   cat: "produce", kind: "percent", value: 20,   title: "20% off fruit and vegetables" },
  { store: "metro",    cat: "bakery",  kind: "amount",  value: 1.5,  title: "$1.50 off bread and bakery" },
  { store: "walmart",  cat: "pantry",  kind: "percent", value: 10,   title: "10% off pantry staples" },
  { store: "nofrills", cat: "produce", kind: "percent", value: 15,   title: "15% off fruit and vegetables" },
  { store: "costco",   cat: "dairy",   kind: "amount",  value: 2,    title: "$2 off dairy" },
  { store: "metro",    cat: "meat",    kind: "percent", value: 10,   title: "10% off meat and fish" },
];
