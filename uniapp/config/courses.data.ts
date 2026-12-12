/**
 * 「技能学习」课程数据的类型定义与本地兜底
 *
 * 真实数据由管理员在网页后台（/manage-5i）维护，存在服务器 data/courses.json，
 * 小程序启动时拉 /api/courses。网络异常或接口未部署时用下面的兜底数据渲染，
 * 保证页面不是空白。
 */

export interface CourseItem {
  id: string;
  title: string;
  category: string;
  /** 封面渐变编号 1-8 */
  cover: number;
  price: number;
  originPrice?: number;
  sales: number;
  tags: string[];
  desc: string;
  link: string;
  featured?: boolean;
  status: number;
  sort?: number;
}

export const FALLBACK_CATEGORIES = [
  "副业变现",
  "创业开店",
  "技能进阶",
  "学习资料",
  "免费专区",
];

export const FALLBACK_COURSES: CourseItem[] = [
  {
    id: "f001",
    title: "小红书起号实战：7 天从 0 到 1000 粉",
    category: "副业变现",
    cover: 1,
    price: 99,
    originPrice: 299,
    sales: 3214,
    tags: ["视频课", "可回放"],
    desc: "账号定位、选题库、封面公式、发布时间全套 SOP。",
    link: "",
    featured: true,
    status: 1,
  },
  {
    id: "f002",
    title: "短视频带货实操：选品·剪辑·投流一条龙",
    category: "副业变现",
    cover: 2,
    price: 199,
    originPrice: 599,
    sales: 1876,
    tags: ["视频课", "案例拆解"],
    desc: "从选品逻辑到千川投放，拆解真实起量账号的完整路径。",
    link: "",
    featured: true,
    status: 1,
  },
  {
    id: "f003",
    title: "Python 数据分析实战（Pandas + 可视化）",
    category: "技能进阶",
    cover: 3,
    price: 169,
    originPrice: 459,
    sales: 2890,
    tags: ["视频课", "含代码"],
    desc: "从环境搭建到真实业务报表，20 个案例把 Pandas 用熟。",
    link: "",
    featured: false,
    status: 1,
  },
  {
    id: "f004",
    title: "Excel 高阶：函数·透视表·自动化",
    category: "技能进阶",
    cover: 4,
    price: 99,
    originPrice: 259,
    sales: 4132,
    tags: ["视频课", "含练习文件"],
    desc: "VLOOKUP 进阶、动态数组、Power Query 自动清洗。",
    link: "",
    featured: false,
    status: 1,
  },
  {
    id: "f005",
    title: "网盘资源整理术：找到、验证、归档",
    category: "免费专区",
    cover: 5,
    price: 0,
    originPrice: 0,
    sales: 8942,
    tags: ["免费", "图文课"],
    desc: "搜索技巧、失效链接判断、提取码识别、批量归档命名规范。",
    link: "",
    featured: true,
    status: 1,
  },
  {
    id: "f006",
    title: "求职简历模板包（20 套可编辑）",
    category: "免费专区",
    cover: 6,
    price: 0,
    originPrice: 0,
    sales: 12035,
    tags: ["免费", "资料包"],
    desc: "技术、运营、销售、应届四个方向，Word 与 PDF 双版本。",
    link: "",
    featured: false,
    status: 1,
  },
];

/** 8 套封面渐变，按 cover 编号取，避免依赖外链图片 */
export const COVER_GRADIENTS: string[] = [
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
  "linear-gradient(135deg, #30cfd0 0%, #330867 100%)",
  "linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)",
  "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)",
];

export function coverStyle(cover: number): string {
  const idx = Math.min(COVER_GRADIENTS.length - 1, Math.max(0, (cover || 1) - 1));
  return `background:${COVER_GRADIENTS[idx]}`;
}
