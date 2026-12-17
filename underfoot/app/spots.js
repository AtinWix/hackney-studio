// Where old photographs in the London Picture Archive were taken. The app links to each picture's page;
// it does not contain the pictures. Viewpoints and directions were judged from each picture, the house
// numbers in its record and the old maps, so they are approximate.
// [archive item, what it shows, year, viewpoint lng, viewpoint lat, compass direction, tall picture?]
export default [
  [67866, 'Horse bus by the railway bridge', '1903', -0.05513, 51.54662, 15],
  [67869, "Taylor's china shop, Morning Lane corner", '1903', -0.0553, 51.5458, 25],
  [67874, 'Empire Fur Stores', '1905', -0.0554, 51.5452, 40],
  [67878, 'Shops at 266 to 284 Mare Street', '1904', -0.0554, 51.5454, 145],
  [67879, "Richardson's sweet shop", '1904', -0.0554, 51.5442, 35],
  [67875, 'Ivy House', '1904', -0.0553, 51.5436, 300, true],
  [67876, 'Shops at 209 to 213 Mare Street', '1904', -0.0553, 51.5415, 235],
  [67882, "Butcher's shop at 173 Mare Street", '1904', -0.0558, 51.54018, 245, true],
  [67954, 'Shops by Bayford Street', '1946', -0.0561, 51.5395, 320],
  [67895, 'Flying Horse pub', '1903', -0.0565, 51.539, 275],
  [67893, 'Roadworks at the Triangle', '1909', -0.0569, 51.5381, 225],
  [67912, 'London and Provincial Bank', '1906', -0.0571, 51.5381, 90, true],
  [67891, 'Boarded-up houses at 89 to 99 Mare Street', '1909', -0.0569, 51.5372, 325],
  [67913, "Henry Green's boot factory", '1909', -0.05695, 51.537, 325, true],
  [359184, 'Cambridge Heath Congregational Church', '1941', -0.0572, 51.5364, 55, true],
  [350478, 'Hackney Empire', '1960', -0.0552, 51.5457, 268, true],
  [337433, 'Postcard of Mare Street', '1900s', -0.05522, 51.54655, 5],
  [67890, 'Railway bridge from Graham Road', '1966', -0.0552, 51.54668, 12],
  [67903, 'Mare Street by Graham Road', '1974', -0.05497, 51.5462, 355],
  [67989, 'Old Town Hall and trolleybus wires', '1949', -0.05495, 51.54728, 10],
  [67991, "T. B. Marshall's tailor's shop", '1936', -0.0549, 51.54739, 90, true],
].map(([item, name, year, lng, lat, compass, tall]) => ({
  item, name: `${name}, ${year}`, at: [lng, lat], yaw: -compass * Math.PI / 180, spread: tall ? 36 : 48,
  url: `https://www.londonpicturearchive.org.uk/view-item?i=${item}`,
}));
