// Small, self-contained scenes. Coordinates are in the 360 × 170 card space.
const ink = '#163f39',
  pine = '#226254',
  leaf = '#679476',
  sage = '#abc398';
const paper = '#fff5d9',
  sand = '#f5cd98',
  clay = '#d96743',
  gold = '#ffaf57';
const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const shape = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
const line = (color, width, d) =>
  `<path fill="none" stroke="${color}" stroke-width="${width}" d="${d}"/>`;
const box = (color, x, y, w, h, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
const dot = (color, x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const place = (x, y, art, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`;

function city(sunX, sunY) {
  return (
    box('#ffebc8', 0, 0, 360, 170) +
    dot('#ffa05f', sunX, sunY, 21) +
    shape(
      paper,
      'M-8 52Q2 44 13 49Q23 37 35 51L53 54H-8 M110 29Q116 23 128 25Q140 12 155 25L188 29Z M235 48Q262 46 272 39Q284 33 292 42Q309 40 315 48Z',
    ) +
    shape(
      '#f6d2a7',
      'M0 72H16V65H28V70H46V56H58V75H89V51H107V70H127V63H162V74H181V54H203V47H218V69H243V59H273V72H318V62H360V140H0Z',
    ) +
    repeat(11, (i) =>
      place(
        i * 36 - 7,
        77 + ((i * 11) % 17),
        box(i % 3 ? '#edbc92' : '#e4ab82', 0, 0, 38, 60) +
          shape('#d98961', 'M-2 0L5 -7H32L39 0Z') +
          repeat(
            3,
            (j) => box('#bb896c', 6 + 10 * j, 6, 4, 9, 2) + box('#ffdfb0', 6 + 10 * j, 21, 4, 8),
          ),
      ),
    )
  );
}

function planter(x, y, s) {
  return place(
    x,
    y,
    shape(
      pine,
      'M-4 -13Q-29 -18 -24 -34Q-11 -33 -5 -23Q-15 -52 -4 -55Q4 -53 2 -26Q9 -47 19 -48Q23 -40 8 -24Q21 -32 25 -25Q23 -16 5 -13Z',
    ) +
      shape(
        leaf,
        'M-6 -14Q-28 -34 -18 -45Q-10 -47 -4 -23Q-1 -44 10 -39Q15 -35 4 -17Q17 -27 21 -20L6 -11Z',
      ) +
      shape(sage, 'M-5 -14Q-19 -25 -14 -30Q-10 -32 -4 -23Q0 -37 5 -30Q7 -28 0 -14Z') +
      shape(clay, 'M-14 -18H14L10 0H-10Z') +
      shape('#ad4b31', 'M6 -16H14L10 0H2Z') +
      box('#f98c51', -16, -21, 32, 6, 1),
    s,
  );
}

// The canopy overlaps the edge of the scene like a foreground frame.
function tree() {
  return (
    shape(
      ink,
      'M331 142Q338 100 331 70L299 32L304 31L332 57L325 7H337L342 77L370 38V55L344 89L345 142Z',
    ) +
    shape('#98684a', 'M334 139Q341 105 335 70L327 8H331L341 77L339 139Z') +
    shape(pine, 'M259 -5Q256 17 276 15Q271 32 296 30Q300 46 318 41Q322 53 345 49Q353 70 371 68V-5Z') +
    shape(
      leaf,
      'M242 -6Q241 7 267 5Q265 20 287 15Q287 29 305 22Q311 41 330 32Q321 45 350 38Q352 57 370 50V-6Z',
    ) +
    shape('#8dab74', 'M275 -3Q275 11 302 9Q301 20 319 17Q316 30 338 22Q347 33 364 26V-3Z') +
    shape(
      '#c5cb84',
      'M296 3Q304 3 308 11Q300 11 296 3M329 16Q331 7 342 8Q338 15 329 16M352 26Q359 25 362 35Q354 34 352 26',
    ) +
    shape(leaf, 'M319 53Q315 61 305 60Q309 53 319 53M350 69Q357 59 362 63Q359 71 350 69')
  );
}

function patio() {
  const chair =
    line(ink, 2, 'M-37 -36L-32 -17L-18 0M-17 -17L-34 0M-32 -17H-16') +
    shape(clay, 'M-39 -37H-22L-19 -26H-36Z') +
    box('#e58a51', -34, -20, 20, 4, 1) +
    line(gold, 1, 'M-36 -34H-24M-35 -30H-23');
  return (
    chair +
    `<g transform="scale(-1 1)">${chair}</g>` +
    line(ink, 3, 'M0 -27V-4M-8 0L0 -5L8 0') +
    box(ink, -20, -30, 40, 4, 2) +
    box('#f7af65', -20, -31, 40, 2, 1) +
    line(ink, 1, 'M-5 -37Q0 -37 -2 -34H-6') +
    shape(paper, 'M-13 -39H-4L-5 -32H-12Z') +
    box(ink, -14, -40, 11, 2, 1) +
    line(pine, 1.1, 'M8 -36L5 -46M8 -36L12 -44') +
    dot(gold, 5, -46, 2) +
    dot(clay, 12, -44, 2) +
    box('#85ab93', 5, -40, 6, 9, 2)
  );
}

function bike() {
  return (
    repeat(
      2,
      (i) => `<circle cx="${i * 36}" cy="0" r="13" fill="none" stroke="${ink}" stroke-width="2.6"/>`,
    ) +
    line('#cf5835', 2.5, 'M0 0L12 -16L18 0H0M18 0L31 -17L12 -14L9 -21M36 0L28 -24') +
    line(ink, 2.4, 'M5 -21H14M28 -24H36L35 -20M18 0L21 4H24') +
    dot(ink, 18, 0, 3) +
    shape('#bb7a47', 'M32 -17H47L44 -8H35Z') +
    line(sand, 1.2, 'M34 -15H46M35 -12H45')
  );
}

function awning(hotel) {
  const stripe = hotel ? clay : pine,
    shade = hotel ? '#ad492f' : ink;
  // Front edge widens slightly towards the viewer, with a scallop per stripe.
  return (
    shape('#bd8962', 'M100 58H316L292 80H100Z') +
    shape(stripe, 'M100 38H304L322 61H82Z') +
    repeat(15, (i) => {
      const a = 100 + 13.6 * i,
        b = 82 + 16 * i;
      return (
        (i % 2 ? shape(paper, `M${a} 38h13.6L${b + 16} 61h-16Z`) : '') +
        shape(i % 2 ? '#f7deb0' : shade, `M${b} 61h16v3a8 7 0 0 1 -16 0Z`)
      );
    })
  );
}

function storefront(hotel) {
  const sign = `<text fill="${paper}" x="202" y="31" font-family="Georgia,serif" font-weight="bold"
    font-size="19" letter-spacing="4" text-anchor="middle">${hotel ? 'HOTEL' : 'CAFÉ'}</text>`;
  const hangingSign =
    line(ink, 2, 'M103 20H64V33M76 20V33M81 20L100 33') +
    dot(ink, 70, 46, 18) +
    dot(paper, 70, 46, 16) +
    dot(clay, 70, 46, 14.5) +
    (hotel
      ? shape(paper, 'M70 36L73 43H81L75 48L77 55L70 51L63 55L65 48L59 43H67Z')
      : shape(paper, 'M61 43H75Q75 53 68 53Q61 53 61 43') +
        line(paper, 1.7, 'M75 44Q83 45 74 50M61 55H76M66 41C69 39 64 38 67 36M71 41C74 39 69 38 72 36'));
  const windows =
    box(ink, 177, 64, 112, 58) +
    box('#438071', 181, 69, 104, 48) +
    shape('#356b5d', 'M181 70H285V80L181 103Z') +
    shape('#7aa591', 'M220 70H237L201 117H184Z M243 70H250L214 117H207Z') +
    repeat(2, (i) =>
      place(
        201 + i * 64,
        66,
        line(ink, 1, 'M0 0V18') +
          dot(paper, 0, 22, 4) +
          shape('#ffc765', 'M-9 22Q-6 14 0 14Q6 14 9 22Z'),
      ),
    ) +
    box('#24564c', 181, 108, 104, 9) +
    box(sand, 181, 106, 104, 3) +
    repeat(4, (i) => box(i === 2 ? gold : paper, 239 + i * 6, 100 + (i % 2), 4, 6, 1)) +
    line(ink, 4, 'M215 70V119M251 70V119M181 78H285') +
    box('#bb7851', 174, 120, 118, 5);
  const door =
    box(ink, 113, 65, 53, 68) +
    box(pine, 118, 72, 43, 60) +
    box('#6c9a87', 122, 77, 35, 34) +
    shape('#94b8a1', 'M139 77H150L125 111H122V100Z') +
    line(ink, 2, 'M139 77V111M122 93H157') +
    box(ink, 122, 115, 35, 14) +
    box('#ffbc69', 154, 102, 2, 9, 1) +
    box('#ad724e', 109, 132, 61, 4);
  const luggage =
    line(ink, 3, 'M64 120V102H77V120') +
    box(clay, 54, 115, 33, 33, 5) +
    line('#fcaa68', 2, 'M60 119V143M66 119V143M72 119V143M78 119V143') +
    dot(ink, 60, 149, 3) +
    dot(ink, 81, 149, 3);
  return (
    city(28, 37) +
    box('#f7ddb1', 0, 125, 360, 45) +
    shape(
      '#e1b48b',
      'M104 126H360V144H266L228 136H82Z M71 150H107L68 156H26Z M234 150H275L224 160H174Z M324 143L360 143V167H270Z',
    ) +
    box('#df986b', 295, 0, 65, 132) +
    box('#ffdda6', 100, 0, 204, 132) +
    box('#b86242', 315, 10, 32, 120) +
    box('#895940', 319, 18, 24, 109) +
    box('#ba764c', 96, 6, 212, 6) +
    box('#fff0c8', 95, 3, 214, 5) +
    box(ink, 98, 12, 208, 26) +
    sign +
    line('#e4b679', 1, 'M111 25H147M257 25H293') +
    dot('#e4b679', 152, 25, 1.5) +
    dot('#e4b679', 252, 25, 1.5) +
    door +
    windows +
    awning(hotel) +
    hangingSign +
    tree() +
    planter(19, 136, 1.05) +
    planter(171, 140, 0.82) +
    (hotel
      ? luggage + planter(273, 139, 0.98)
      : place(69, 150, patio(), 0.95) + place(228, 151, patio())) +
    place(289, 138, bike(), 0.93) +
    shape(
      pine,
      'M-3 119Q7 119 11 139Q21 132 25 147Q40 143 43 160Q56 155 64 172H-3Z M304 174Q319 156 332 163Q335 150 348 156Q346 141 365 142V174Z',
    ) +
    shape(
      leaf,
      'M-2 136Q12 141 10 155Q17 147 22 161Q38 153 42 171H-2Z M326 172Q335 157 346 166Q349 155 365 153V172Z',
    )
  );
}

function park(free) {
  const bench =
    line(ink, 4, 'M11 0V-39M81 0V-39M20 -17V0M90 -17V0') +
    repeat(2, (i) => box(clay, 0, -42 + i * 10, 89, 8, 2)) +
    shape('#eb9057', 'M0 -21H89L100 -14H8Z') +
    box('#a65437', 8, -15, 92, 4, 2);
  return (
    city(free ? 138 : 234, 43) +
    box(sage, 0, 101, 360, 69) +
    repeat(15, (i) => dot(i % 2 ? leaf : '#84a679', i * 26, 100, 10 + ((i * 3) % 9))) +
    box('#81b6a2', 0, 98, 360, 21) +
    line(paper, 1.6, 'M87 106H127M140 111H182M111 110H116M199 104H246M305 110H349') +
    shape('#bcce8a', 'M0 111Q113 112 191 121Q261 115 360 111V170H0Z') +
    shape('#ffdfab', 'M113 114Q352 130 178 142Q77 153 70 170H272Q206 160 261 143Q323 122 113 114Z') +
    tree() +
    `<g transform="translate(436 -17) scale(-1.23 1.23)">${tree()}</g>` +
    line(pine, 1.6, 'M151 44L156 48L161 44M168 37L172 40L176 37M161 56L164 58L167 56') +
    place(69, 148, bench) +
    place(268, 132, bike()) +
    shape(
      pine,
      'M0 95Q35 92 33 124Q59 119 59 155Q75 146 96 170H0Z M280 170Q299 151 315 157Q317 126 339 135Q350 116 360 120V170Z',
    ) +
    repeat(8, (i) => dot(i % 2 ? paper : gold, i * 6 + 5, 133 + ((i * 7) % 30), 2.5))
  );
}

function office(interview) {
  const chair =
    box(pine, 0, 0, 57, 46, 11) + box(ink, -3, 43, 63, 8, 4) + line(ink, 5, 'M8 50L4 76M48 50L52 76');
  const laptop =
    shape(ink, 'M151 86H197L202 116H156Z') + dot(sage, 177, 101, 3) + box('#678679', 155, 115, 64, 3);
  return (
    city(238, 33) +
    box('#eec08f', 0, 0, 84, 132) +
    box(sand, 289, 0, 71, 132) +
    box('#ffe1b0', 0, 130, 360, 40) +
    line('#935d40', 5, 'M84 0V105H289V0M151 0V105M220 0V105M84 19H289') +
    box(paper, 75, 106, 222, 7) +
    shape('#edc18d', 'M0 130H228L155 170H0Z M294 130L228 170H360V130Z') +
    box(ink, 14, 25, 54, 65) +
    box(paper, 18, 29, 46, 57) +
    dot(clay, 37, 47, 11) +
    shape(leaf, 'M23 70L50 47L59 60V81H23Z') +
    shape(pine, 'M23 81V59L59 77V81Z') +
    line(ink, 1.5, 'M182 0V24') +
    dot(paper, 182, 42, 8) +
    shape(clay, 'M155 42Q159 24 182 24Q205 24 209 42Z') +
    place(89, 88, chair) +
    place(220, 88, chair) +
    (interview ? '' : place(159, 78, chair, 0.95)) +
    line(ink, 6, 'M92 122L85 172M271 122L278 172') +
    shape('#e9965c', 'M93 107H270L296 124H62Z') +
    box('#a8583b', 62, 124, 234, 6) +
    (interview ? shape(paper, 'M146 109H182L198 120H159Z') + line(ink, 2, 'M190 110L205 119') : laptop) +
    repeat(
      2,
      (i) => box(paper, 110 + i * 122, 99, 13, 15, 3) + line(paper, 2, `M${122 + i * 122} 102q9 0 0 8`),
    ) +
    planter(319, 155, 1.9) +
    planter(36, 170, 1.25)
  );
}

function conference() {
  const lectern =
    shape('#b05234', 'M71 92H129L122 151H76Z') +
    box('#e27f48', 65, 88, 67, 9, 2) +
    box('#893e2e', 70, 146, 58, 6, 2) +
    line(ink, 2.5, 'M108 88V77Q108 66 95 66') +
    box(ink, 87, 63, 11, 6, 3) +
    dot(paper, 99, 111, 8) +
    shape(pine, 'M94 112L98 108L100 112L105 108L102 115Z');
  const crowd = (x, y, shade, color) =>
    place(
      x,
      y,
      shape(color, 'M-23 35Q-22 10-2 9Q20 9 22 35Z') +
        dot(shade, 0, 1, 12) +
        shape(shade, 'M-15 5Q-17 -13-2 -14Q14 -14 14 4Z'),
    );
  return (
    box('#ffdfa9', 0, 0, 360, 170) +
    repeat(12, (i) => box('#f4c48c', i * 34, 0, 3, 132)) +
    box('#e6a762', 0, 129, 360, 41) +
    box('#b56839', 0, 138, 360, 6) +
    box(pine, 112, 13, 196, 99, 4) +
    box('#fffae9', 117, 18, 186, 88, 2) +
    box(ink, 106, 10, 208, 7, 3) +
    box(ink, 106, 109, 208, 6, 3) +
    box(leaf, 136, 31, 74, 5, 2) +
    box(sage, 136, 41, 52, 3, 1) +
    line(sage, 1.5, 'M138 53V93H229') +
    repeat(5, (i) =>
      box(
        i === 4 ? clay : '#7fbba1',
        145 + i * 17,
        93 - [11, 22, 17, 29, 40][i],
        11,
        [11, 22, 17, 29, 40][i],
        2,
      ),
    ) +
    dot('#f8d195', 264, 61, 24) +
    shape(clay, 'M264 61V37A24 24 0 0 1 284.8 73Z') +
    shape(pine, 'M264 61L284.8 73A24 24 0 0 1 240 61Z') +
    box(leaf, 248, 91, 32, 3, 1) +
    box('#f6ba7e', 0, 0, 35, 129) +
    repeat(3, (i) => box(clay, 3 + i * 12, 0, 5, 129, 2)) +
    dot('#d47e48', 76, 54, 13) +
    shape(ink, 'M62 60Q54 33 77 37Q89 38 91 49Q80 50 74 45L69 56Z') +
    shape(pine, 'M57 102Q55 66 71 65H78Q96 70 90 98Z') +
    shape(paper, 'M69 66L76 67L80 80Z') +
    line(pine, 9, 'M82 74L95 80L115 72') +
    line('#ca7440', 5, 'M117 72L123 69') +
    lectern +
    planter(331, 139, 1.18) +
    repeat(8, (i) =>
      crowd(i * 51 - 1, 146 + (i % 3) * 4, i % 2 ? ink : '#6e4635', i % 3 ? leaf : clay),
    ) +
    repeat(7, (i) =>
      crowd(i * 59 + 20, 164 - (i % 2) * 5, i % 2 ? '#52362c' : ink, i % 2 ? pine : '#be5e3b'),
    )
  );
}
export function sceneArt(id) {
  let drawing;
  if (id === 'conference') drawing = conference();
  else if (id === 'meeting' || id === 'interview') drawing = office(id === 'interview');
  else if (id === 'friend' || id === 'free') drawing = park(id === 'free');
  else drawing = storefront(id === 'hotel');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`;
}
