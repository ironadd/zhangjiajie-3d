import * as T from 'three';
import { workshop } from './geometry.js';
import { finishes } from './finishes.js';
import { pillars } from './sandstone.js';
import { vegetation } from './flora.js';
import { boardwalk, elevator } from './architecture.js';
import { creek } from './water.js';
import { lift, positions, place, valley, rim, spur, trails } from './plan.js';
import { walkwayHeight } from './height.js';

const eye = (id, h = 1.85, side = 0) => place(positions[id], side, h);
function towards(section, id, count, side = 0, h = 1.25) {
  return place(section.path[section.stops[id] + count], side, h);
}
// Each view can start on its own trail. Stations such as the cliff lip
// and lower hall stay in place even on the narrower screens of phones.
const shots = [
  [
    'panorama',
    '乾坤柱全景',
    '袁家界南缘，石柱从峡谷中拔起。橙褐色岩层间，几丛松树沿着石缝生长。',
    [-172, 48, -159],
    [0, -6, 3],
  ],
  [
    'meeting',
    '千里相会',
    '沿溪往前走，左侧两道砂岩石壁隔谷相望。',
    eye('meeting', 2.04),
    [306, -312, 871],
    1,
    true,
  ],
  [
    'pool',
    '金鞭溪',
    '从岸边的卵石望向浅潭，溪水穿过树下的阴影。',
    eye('pool', 2.28, 0.64),
    towards(valley, 'pool', 14, 9, -1.37),
    1,
    true,
  ],
  [
    'library',
    '秀才藏书',
    '山壁一层层叠起，像把整摞线装书立在林梢。',
    eye('library', 2),
    [895, -339, 543],
    1,
    true,
  ],
  [
    'grove',
    '楠木坪',
    '溪流在林间转弯，石板路贴着北岸通往水绕四门。',
    eye('grove'),
    towards(valley, 'grove', 21, 0.69),
    1,
    true,
  ],
  [
    'branch',
    '金鞭溪桥',
    '过桥进入溪南的林子，支线尽头有一座听溪亭。',
    eye('cross', 1.86, 0.12),
    [1557, -486, 463],
    2,
    true,
  ],
  [
    'pavilion',
    '听溪亭',
    '黛瓦屋脊掩在树间，檐下可以回望来时的溪桥。',
    towards(spur, 'rest', -17, 0, 2.3),
    eye('rest', 2.17),
    2,
    true,
  ],
  [
    'confluence',
    '水绕四门',
    '离开溪畔，沿林谷往北，到百龙天梯下站。',
    eye('watergate', 2.6),
    towards(valley, 'watergate', 15, 2),
    1,
    true,
  ],
  [
    'lift',
    '百龙天梯',
    '三条钢架依山并列。选「乘梯」，从地下井道升向袁家界。',
    [2332, -262, -365],
    [2327, -287, -664],
    3,
  ],
  [
    'hall',
    '候梯厅',
    '穿过朱柱门廊，走进百龙天梯的中央轿厢。',
    towards(valley, 'hall', -23, 0, 2.1),
    eye('hall', 3),
    3,
    true,
  ],
  [
    'truss',
    '空中连廊',
    '走过高架连廊，左转沿山脊向袁家界进发。',
    [2333, -180, -711],
    [2327, -185, -688],
    3,
    true,
  ],
  [
    'soldiers',
    '神兵聚会',
    '望向南面的峡谷，成列的岩峰在山腰露头。',
    eye('ranks', 3),
    [2141, -234, -390],
    4,
    true,
  ],
  [
    'rim',
    '绝壁长廊',
    '一边是山林，一边是峡谷。石阶沿坡折向西。',
    eye('rim', 2.17),
    towards(rim, 'rim', 24),
    4,
    true,
  ],
  [
    'garden',
    '后花园',
    '树梢高低错落，林间露出远处的石峰。',
    eye('garden', 2.9),
    [641, -82, 84],
    4,
    true,
  ],
  [
    'maze',
    '迷魂台',
    '峰墙在脚下分开，能看见纵横节理如何将砂岩切成一道道石柱。',
    [275, 64, -124],
    [260, -94, 119],
    5,
  ],
  [
    'pillar',
    '乾坤柱观景台',
    '从栏杆边抬头看柱顶，再向下看石壁中段收窄的轮廓。',
    eye('pillar', 2.17, -0.48),
    [0, 1, 0],
    5,
    true,
  ],
  [
    'summit',
    '石上青松',
    '俯瞰乾坤柱顶部，松树从斜面的裂隙伸向光亮处。',
    [31, 89, 39],
    [1, 69, 0],
    5,
  ],
  [
    'span',
    '天下第一桥',
    '峡谷两侧的岩壁仍有一段相连，桥下是一扇天然石门。',
    [-429, -72, -2],
    [-414, -44, -124],
    5,
  ],
  [
    'wishes',
    '同心锁',
    '桥边的黄铜锁与红绸连成一线，沿桥西行便到祈福台。',
    towards(rim, 'arch', -13, 0.31, 1.73),
    towards(rim, 'arch', 1, 0.16, 1.06),
    5,
    true,
  ],
  [
    'west',
    '祈福台',
    '走到西端的小亭，回头可以望见来时的石梁。',
    towards(rim, 'prayer', -17, 0, 2.04),
    eye('prayer', 2.18),
    5,
    true,
  ],
  [
    'aerial',
    '武陵源鸟瞰',
    '从高处辨认金鞭溪的走向，以及袁家界高台外缘的成片峰林。',
    [804, 1155, 1976],
    [760, -150, 0],
  ],
];
export const views = shots.map(([id, name, desc, eye, target, route = 0, fixed = false]) => ({
  id,
  name,
  desc,
  eye,
  target,
  route,
  fixed,
}));
export function buildLandmarks({ scene, height }) {
  const g = workshop(scene),
    m = finishes(),
    obstacles = [];
  const lamps = new T.MeshStandardMaterial({
    name: '灯笼与引导灯',
    emissive: 0xff8b23,
    emissiveIntensity: 0.38,
    color: 0xe86b1e,
  });
  const plants = vegetation(scene, height, g, m, obstacles);
  const towers = pillars(g, m, height, plants, obstacles);
  boardwalk(g, m, lamps);
  const cars = elevator(scene, g, m, lamps);
  const flow = creek(g, m, plants);
  plants.understory();
  const { x, z, high } = lift;
  obstacles.push([x - 10.8, z - 4.9, x + 10.8, z + 4.9, high + 7.5]);
  for (const [X, Z, W, D, Y] of [
    [x, z + 60, 11, 7.4, lift.low + 7.8],
    [x, z - 31.5, 3, 28, high + 3.3],
  ]) {
    obstacles.push([X - W, Z - D, X + W, Z + D, Y]);
  }
  for (const id of ['rest', 'prayer']) {
    const p = positions[id];
    obstacles.push([p.x - 4.17, p.z - 4.17, p.x + 4.17, p.z + 4.17, p.y + 5.77]);
  }
  return {
    views,
    trails,
    walk: trails[0].walk,
    walkwayHeight,
    towers,
    obstacles,
    ride: cars.ride,
    update(seconds, camera, options) {
      lamps.emissiveIntensity = options?.mode === 'night' ? 3.74 : 0.38;
      flow(seconds);
      cars.move(seconds);
    },
  };
}
