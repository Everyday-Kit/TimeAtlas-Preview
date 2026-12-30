// Optional maintainer tool. Run with world-atlas@2.0.2 and topojson-client@3.1.0
// in the Node resolution path. Redirect stdout to src/data/coastline.txt.
const { feature } = require("topojson-client");
const atlas = require("world-atlas/land-110m.json");
const land = feature(atlas, atlas.objects.land).features[0].geometry;
const paths = [];
for (const shape of land.coordinates) {
  for (const ring of shape) {
    // Unwrap adjacent longitudes before quantizing to tenths of a degree.
    let last = ring[0][0];
    const pts = ring.map(([x, y]) => {
      last = x + 360 * Math.round((last - x) / 360);
      return [Math.round((last + 180) * 10), Math.round((90 - y) * 10)];
    });
    // The only ring enclosing a pole in this dataset is Antarctica.
    if (last !== ring[0][0]) pts.push([3600, 1800], [0, 1800]);
    for (const d of [-3600, 0, 3600]) {
      if (pts.some(([x]) => x + d > 0 && x + d < 3600))
        paths.push("M" + pts.map(([x, y]) => [x + d, y].join(" ")).join(" ") + "Z");
    }
  }
}
process.stdout.write(paths.join(""));
