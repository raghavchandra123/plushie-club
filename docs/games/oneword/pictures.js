export const KINDS = {
  animals: [
    'cat', 'dog', 'rabbit', 'mouse', 'panda', 'lion', 'cow', 'pig', 'monkey', 'elephant', 'giraffe', 'zebra', 'two-hump-camel', 'kangaroo', 'horse',
    'hedgehog', 'sloth', 'polar-bear', 'bat', 'snake', 'turtle', 'frog', 'rooster', 'owl', 'penguin', 'parrot', 'flamingo', 'swan', 'peacock',
    'hatching-chick', 'butterfly', 'honeybee', 'lady-beetle', 'spider', 'snail', 'spouting-whale', 'dolphin', 'octopus', 'shark', 'crab', 'jellyfish', 'tropical-fish',
  ],
  food: [
    'red-apple', 'banana', 'watermelon', 'pineapple', 'cherries', 'grapes', 'lemon', 'carrot', 'hot-pepper', 'broccoli',
    'croissant', 'cheese-wedge', 'cooking', 'bacon', 'hamburger', 'french-fries', 'pizza', 'hot-dog', 'sushi', 'spaghetti', 'popcorn', 'salt', 'honey-pot',
    'doughnut', 'birthday-cake', 'chocolate-bar', 'lollipop', 'ice-cream', 'hot-beverage', 'teapot', 'baby-bottle', 'wine-glass', 'beer-mug', 'tropical-drink',
  ],
  legends: ['unicorn', 'dragon', 't-rex', 'ghost', 'alien', 'robot', 'crown', 'magic-wand', 'person-merpeople', 'person-vampire', 'castle', 'ninja', 'person-superhero', 'santa-claus', 'jack-o-lantern'],
  places: ['desert-island', 'camping', 'volcano', 'snow-capped-mountain', 'house', 'hospital', 'school', 'statue-of-liberty', 'ferris-wheel', 'roller-coaster', 'carousel-horse', 'circus-tent', 'bridge-at-night', 'moai', 'playground-slide'],
  sky: ['sun', 'cloud-with-rain', 'cloud-with-lightning', 'snowflake', 'rainbow', 'tornado', 'umbrella', 'fire', 'water-wave', 'ice', 'snowman', 'rocket', 'astronaut', 'crescent-moon', 'ringed-planet', 'telescope', 'globe-showing-europe-africa', 'star'],
  plants: ['cactus', 'palm-tree', 'christmas-tree', 'sunflower', 'rose', 'four-leaf-clover', 'maple-leaf', 'mushroom', 'seedling', 'nest-with-eggs', 'spider-web', 'rock', 'feather', 'paw-prints'],
  transport: ['taxi', 'fire-engine', 'ambulance', 'tractor', 'racing-car', 'bicycle', 'skateboard', 'locomotive', 'airplane', 'helicopter', 'sailboat', 'anchor', 'parachute'],
  sport: ['soccer-ball', 'tennis', 'flag-in-hole', 'bowling', 'boxing-glove', 'ice-skate', 'skis', 'fishing-pole', 'diving-mask', 'person-surfing', 'person-climbing', 'trophy', 'bullseye', 'roller-skate'],
  stage: ['guitar', 'trumpet', 'drum', 'musical-keyboard', 'microphone', 'headphone', 'musical-notes', 'bell', 'artist-palette', 'performing-arts', 'clapper-board', 'camera', 'television', 'woman-dancing', 'mirror-ball', 'clown-face'],
  play: ['game-die', 'chess-pawn', 'video-game', 'puzzle-piece', 'kite', 'teddy-bear', 'yo-yo', 'balloon', 'party-popper', 'wrapped-gift', 'fireworks', 'piata', 'nesting-dolls'],
  home: ['bed', 'bathtub', 'toilet', 'shower', 'couch-and-lamp', 'door', 'light-bulb', 'candle', 'key', 'broom', 'toothbrush', 'telephone', 'alarm-clock', 'plunger', 'roll-of-paper', 'shopping-cart'],
  desk: ['open-book', 'envelope', 'package', 'battery', 'electric-plug', 'money-bag', 'pencil', 'newspaper', 'magnifying-glass-tilted-left', 'graduation-cap', 'hourglass-not-done', 'world-map', 'balance-scale'],
  tools: ['hammer', 'carpentry-saw', 'ladder', 'scissors', 'magnet', 'flashlight', 'brick', 'gear', 'sewing-needle', 'yarn', 'knot'],
  clothes: ['dress', 'socks', 'running-shoe', 'high-heeled-shoe', 'top-hat', 'scarf', 'necktie', 'bikini', 'glasses', 'sunglasses', 'watch', 'ring', 'gem-stone', 'lipstick', 'luggage'],
  body: ['brain', 'eye', 'ear', 'nose', 'mouth', 'tooth', 'bone', 'anatomical-heart', 'lungs', 'flexed-biceps', 'red-heart', 'syringe', 'stethoscope', 'pill', 'microscope', 'dna', 'microbe', 'x-ray', 'thermometer', 'adhesive-bandage'],
  people: ['cook', 'detective', 'firefighter', 'police-officer', 'guard', 'judge', 'scientist', 'baby', 'sleeping-face', 'cowboy-hat-face'],
};

export const PICTURES = Object.values(KINDS).flat();

// Too easy to mistake for each other to sit on the same board.
export const LOOKALIKES = [
  ['cat', 'dog'],
  ['horse', 'carousel-horse'],
  ['panda', 'polar-bear'],
  ['red-heart', 'anatomical-heart'],
  ['palm-tree', 'desert-island'],
  ['volcano', 'snow-capped-mountain'],
  ['fire-engine', 'ambulance'],
  ['french-fries', 'popcorn'],
  ['glasses', 'sunglasses'],
  ['ring', 'gem-stone'],
  ['ice-skate', 'roller-skate'],
  ['globe-showing-europe-africa', 'world-map'],
  ['person-surfing', 'water-wave'],
  ['bathtub', 'shower'],
  ['lemon', 'banana'],
  ['police-officer', 'guard', 'firefighter'],
  ['judge', 'scientist', 'person-superhero'],
  ['baby', 'sleeping-face', 'cowboy-hat-face'],
];
