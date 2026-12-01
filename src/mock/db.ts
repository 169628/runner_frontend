// 純前端開發用的假資料庫（VITE_USE_MOCK=true 時由 mock/adapter.ts 讀寫）
// 內容取自設計稿 pacer.pen；「今天」固定為設計稿的時間點，讓報名標籤等狀態與設計稿一致。
import type { AdminEventDetail, CrawlLog, User } from '@/types'

/** 假資料的「今天」 */
export const MOCK_NOW = '2026-10-17T08:12:00+08:00'

/** 測試帳號共用的密碼 */
export const DEMO_PASSWORD = 'pacer1234'

/** 封面圖片路徑：public/images/xxx.jpg */
function img(name: string) {
  return `/images/${name}.jpg`
}

/**
 * 假資料庫裡的使用者
 * 比 API 回傳的 User 多了 id、登入方式、Google 綁定資訊與密碼欄位；
 * 回傳給前端時由 adapter.ts 的 toPublicUser() 轉成後端規格的 User
 */
export interface MockUser {
  id: number
  nickname: string
  email: string
  role: User['role']
  /** PASSWORD：帳密註冊；GOOGLE：Google 帳號（沒有密碼） */
  authProvider: 'PASSWORD' | 'GOOGLE'
  google: { linked: boolean; email: string | null; needsReauth: boolean }
  mustChangePassword: boolean
  createdAt: string
  password: string | null
  /** 管理員產生的臨時密碼 */
  tempPassword: string | null
}

/**
 * 建立一筆使用者資料
 * 預設：一般帳密註冊、未綁定 Google、密碼為 DEMO_PASSWORD；不同的地方用 extra 覆蓋
 */
function u(
  id: number,
  nickname: string,
  email: string,
  role: User['role'],
  createdAt: string,
  extra: Partial<MockUser> = {},
): MockUser {
  return {
    id,
    nickname,
    email,
    role,
    authProvider: 'PASSWORD',
    google: { linked: false, email: null, needsReauth: false },
    mustChangePassword: false,
    createdAt: `${createdAt}T09:00:00+08:00`,
    password: DEMO_PASSWORD,
    tempPassword: null,
    ...extra,
  }
}

// 以 Google 帳號註冊的會員沒有密碼
const googleUser = { authProvider: 'GOOGLE' as const, password: null }

// 測試帳號見 README；登入頁下方也有一鍵帶入
export const users: MockUser[] = [
  u(1, '林管理', 'admin@pacer.tw', 'ADMIN', '2026-06-01'),
  u(2, '皮皮', 'pipi@pacer.tw', 'ADMIN', '2026-06-01'),
  u(3, '王大衛', 'david.w@pacer.tw', 'ADMIN', '2026-06-03'),
  u(1024, '陳小跑', 'runner@pacer.tw', 'USER', '2026-08-12'),
  u(1027, '張雅婷', 'yating.c@gmail.com', 'USER', '2026-09-02', {
    ...googleUser,
    google: { linked: true, email: 'yating.c@gmail.com', needsReauth: false },
  }),
  u(1029, '李承恩', 'chengen@gmail.com', 'USER', '2026-09-15'),
  u(1031, '黃柏翰', 'bohan.h@yahoo.com.tw', 'USER', '2026-09-28', {
    password: null,
    tempPassword: 'Pcr-7K2q-9Xm',
    mustChangePassword: true,
  }),
  u(1036, '吳佩珊', 'peishan@gmail.com', 'USER', '2026-10-03', {
    ...googleUser,
    google: { linked: true, email: 'peishan@gmail.com', needsReauth: false },
  }),
]

type EventSeed = Omit<AdminEventDetail, 'sourceName' | 'submittedAt' | 'publishedAt' | 'updatedBy'> & Partial<AdminEventDetail>

/**
 * 建立一筆活動資料，依來源與狀態自動補上這幾個欄位（有傳的話以傳入的為準）：
 * 1. 手動新增：沒有來源網站、沒有送審時間，更新者是管理員
 * 2. 爬取來的：來源網站為運動筆記，送審時間 = 更新時間
 * 3. 已發布或已下架的才有發布時間
 */
function ev(e: EventSeed): AdminEventDetail {
  const isManual = e.source === 'MANUAL'
  const wasPublished = e.status === 'PUBLISHED' || e.status === 'CLOSED'

  return {
    sourceName: isManual ? null : '運動筆記',
    submittedAt: isManual ? null : e.updatedAt,
    publishedAt: wasPublished ? e.updatedAt : null,
    updatedBy: isManual ? '林管理' : null,
    ...e,
  }
}

// 活動：涵蓋待審核、已發布、已棄用、已下架各種狀態
export const events: AdminEventDetail[] = [
  ev({
    id: 128,
    name: '日月潭環湖半程馬拉松',
    category: 'MARATHON',
    county: '南投縣',
    district: '魚池鄉',
    venue: '向山遊客中心廣場',
    organizer: '南投縣政府',
    eventDate: '2026-11-16',
    registrationStart: '2026-08-01',
    registrationEnd: '2026-10-31',
    registrationUrl: 'https://www.sunmoonlake-marathon.tw/signup',
    description:
      '沿著日月潭環湖公路奔跑，晨光從水社大山後升起，湖面由深藍漸轉為金色。賽道全程封路，沿途經過向山、玄奘寺與伊達邵，起伏適中，適合想挑戰個人最佳成績的跑者。\n\n大會提供完賽獎牌、晶片計時與沿途補給站，終點設有休息區與寄物服務。',
    coverUrl: img('cover-sunrise'),
    divisions: [
      { name: '半程馬拉松', distanceKm: 21.0975, startTime: '06:00', feeNtd: 1200 },
      { name: '挑戰組', distanceKm: 10, startTime: '06:30', feeNtd: 900 },
      { name: '健康組', distanceKm: 5, startTime: '07:00', feeNtd: 700 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-10-02T11:15:00+08:00',
  }),
  ev({
    id: 129,
    name: '太魯閣峽谷馬拉松',
    category: 'MARATHON',
    county: '花蓮縣',
    district: '秀林鄉',
    venue: '太魯閣牌樓',
    organizer: '花蓮縣政府',
    eventDate: '2026-11-08',
    registrationStart: '2026-07-15',
    registrationEnd: '2026-10-20',
    registrationUrl: 'https://www.taroko-marathon.tw',
    description: '穿越立霧溪峽谷與燕子口，在大理石峭壁間奔跑，是全台最具代表性的峽谷賽道。',
    coverUrl: img('cover-mist'),
    divisions: [
      { name: '全程馬拉松', distanceKm: 42.195, startTime: '05:30', feeNtd: 1500 },
      { name: '半程馬拉松', distanceKm: 21.0975, startTime: '06:00', feeNtd: 1200 },
      { name: '挑戰組', distanceKm: 12, startTime: '06:30', feeNtd: 900 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-09-28T09:30:00+08:00',
  }),
  ev({
    id: 130,
    name: '高雄港灣夜跑',
    category: 'ROAD_RUN',
    county: '高雄市',
    district: '鹽埕區',
    venue: '駁二藝術特區',
    organizer: '高雄市政府運動發展局',
    eventDate: '2026-11-22',
    registrationStart: '2026-09-01',
    registrationEnd: '2026-11-10',
    registrationUrl: 'https://www.kh-harbor-run.tw',
    description: '從駁二出發沿著港灣夜景奔跑，經過高雄流行音樂中心與輕軌沿線。',
    coverUrl: img('cover-runners'),
    divisions: [
      { name: '挑戰組', distanceKm: 10, startTime: '18:30', feeNtd: 800 },
      { name: '休閒組', distanceKm: 5, startTime: '18:45', feeNtd: 600 },
    ],
    status: 'PUBLISHED',
    source: 'SCHEDULED_CRAWL',
    updatedAt: '2026-10-06T10:12:00+08:00',
  }),
  ev({
    id: 131,
    name: '陽明山越野挑戰',
    category: 'TRAIL',
    county: '臺北市',
    district: '北投區',
    venue: '陽明山國家公園遊客中心',
    organizer: '臺北市體育總會',
    eventDate: '2026-12-06',
    registrationStart: '2026-09-15',
    registrationEnd: '2026-11-20',
    registrationUrl: 'https://www.yangmingshan-trail.tw',
    description: '穿越擎天崗草原與冷水坑步道，累積爬升約 1,100 公尺。',
    coverUrl: img('cover-city-night'),
    divisions: [
      { name: '挑戰組', distanceKm: 25, startTime: '06:00', feeNtd: 1400 },
      { name: '體驗組', distanceKm: 12, startTime: '06:30', feeNtd: 1000 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-09-25T15:00:00+08:00',
  }),
  ev({
    id: 132,
    name: '台中花博路跑',
    category: 'ROAD_RUN',
    county: '臺中市',
    district: '后里區',
    venue: '后里森林園區',
    organizer: '臺中市政府',
    eventDate: '2026-12-13',
    registrationStart: '2026-09-20',
    registrationEnd: '2026-11-30',
    registrationUrl: 'https://www.taichung-flora-run.tw',
    description: '在花博園區與后豐鐵馬道間穿梭，賽道平坦，適合親子同行。',
    coverUrl: img('cover-meadow'),
    divisions: [
      { name: '挑戰組', distanceKm: 10, startTime: '07:00', feeNtd: 700 },
      { name: '親子組', distanceKm: 3, startTime: '07:30', feeNtd: 500 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-09-22T10:00:00+08:00',
  }),
  ev({
    id: 133,
    name: '臺北馬拉松',
    category: 'MARATHON',
    county: '臺北市',
    district: '信義區',
    venue: '臺北市政府市民廣場',
    organizer: '臺北市政府體育局',
    eventDate: '2026-12-20',
    registrationStart: '2026-08-15',
    registrationEnd: '2026-11-15',
    registrationUrl: 'https://www.taipeimarathon.org.tw',
    description: '國際認證的城市馬拉松，路線行經仁愛路、中山北路與河濱公園。',
    coverUrl: img('cover-cliffs'),
    divisions: [
      { name: '全程馬拉松', distanceKm: 42.195, startTime: '06:30', feeNtd: 1600 },
      { name: '半程馬拉松', distanceKm: 21.0975, startTime: '06:40', feeNtd: 1300 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-09-20T10:00:00+08:00',
  }),
  ev({
    id: 134,
    name: '池上稻浪馬拉松',
    category: 'MARATHON',
    county: '臺東縣',
    district: '池上鄉',
    venue: '池上大坡池',
    organizer: '池上鄉公所',
    eventDate: '2026-11-29',
    registrationStart: '2026-08-20',
    registrationEnd: '2026-10-22',
    registrationUrl: 'https://www.chishang-run.tw',
    description: '在金黃稻浪與中央山脈間奔跑，伯朗大道是全程最美的一段。',
    coverUrl: img('cover-meadow'),
    divisions: [
      { name: '全程馬拉松', distanceKm: 42.195, startTime: '05:30', feeNtd: 1400 },
      { name: '半程馬拉松', distanceKm: 21.0975, startTime: '06:00', feeNtd: 1100 },
      { name: '休閒組', distanceKm: 10, startTime: '06:30', feeNtd: 800 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-09-18T10:00:00+08:00',
  }),
  ev({
    id: 135,
    name: '大溪河岸接力賽',
    category: 'RELAY',
    county: '桃園市',
    district: '大溪區',
    venue: '大溪河濱公園',
    organizer: '桃園市體育總會',
    eventDate: '2026-12-27',
    registrationStart: '2026-10-01',
    registrationEnd: '2026-12-05',
    registrationUrl: 'https://www.daxi-relay.tw',
    description: '4 人一隊，每棒 5 公里，沿著大漢溪河濱自行車道接力。',
    coverUrl: img('cover-runners'),
    divisions: [{ name: '4 人接力', distanceKm: 20, startTime: '07:00', feeNtd: 2400 }],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-10-01T10:00:00+08:00',
  }),
  ev({
    id: 136,
    name: '淡水河岸夕陽路跑',
    category: 'ROAD_RUN',
    county: '新北市',
    district: '淡水區',
    venue: '淡水漁人碼頭',
    organizer: '新北市政府體育處',
    eventDate: '2027-01-03',
    registrationStart: '2026-10-10',
    registrationEnd: '2026-12-10',
    registrationUrl: 'https://www.tamsui-sunset-run.tw',
    description: '傍晚從漁人碼頭出發，沿淡水河岸迎著夕陽回到終點。',
    coverUrl: img('cover-mist'),
    divisions: [
      { name: '挑戰組', distanceKm: 10, startTime: '16:00', feeNtd: 800 },
      { name: '休閒組', distanceKm: 5, startTime: '16:15', feeNtd: 600 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-10-10T10:00:00+08:00',
  }),
  ev({
    id: 137,
    name: '恆春半島超級馬拉松',
    category: 'MARATHON',
    county: '屏東縣',
    district: '恆春鎮',
    venue: '恆春古城南門',
    organizer: '屏東縣政府',
    eventDate: '2027-01-17',
    registrationStart: '2026-09-01',
    registrationEnd: '2026-12-15',
    registrationUrl: 'https://www.hengchun-ultra.tw',
    description: '環繞恆春半島海岸線，途經關山、龍磐草原與佳樂水。',
    coverUrl: img('cover-cliffs'),
    divisions: [
      { name: '超級馬拉松', distanceKm: 50, startTime: '04:30', feeNtd: 2200 },
      { name: '半程馬拉松', distanceKm: 21.0975, startTime: '06:00', feeNtd: 1200 },
    ],
    status: 'PUBLISHED',
    source: 'MANUAL',
    updatedAt: '2026-09-10T10:00:00+08:00',
  }),
  ev({
    id: 201,
    name: '2026 宜蘭冬山河路跑',
    category: 'ROAD_RUN',
    county: '宜蘭縣',
    district: '冬山鄉',
    venue: '冬山河親水公園',
    organizer: '宜蘭縣政府',
    eventDate: '2026-12-27',
    registrationStart: '2026-10-15',
    registrationEnd: '2026-11-30',
    registrationUrl: 'https://www.dongshanriver-run.tw/register',
    description: '沿著冬山河自行車道奔跑，途經親水公園與利澤簡橋，全程平坦，適合初次參賽與親子同行的跑者。',
    coverUrl: img('cover-runners'),
    divisions: [
      { name: '挑戰組', distanceKm: 10, startTime: '07:00', feeNtd: 800 },
      { name: '休閒組', distanceKm: 5, startTime: '07:20', feeNtd: 600 },
    ],
    status: 'PENDING',
    source: 'SCHEDULED_CRAWL',
    updatedAt: '2026-10-09T03:02:00+08:00',
  }),
  ev({
    id: 202,
    name: '阿里山雲海越野賽',
    category: 'TRAIL',
    county: '嘉義縣',
    district: '阿里山鄉',
    venue: '阿里山森林遊樂區',
    organizer: '嘉義縣政府',
    eventDate: '2027-01-10',
    registrationStart: '2026-10-20',
    registrationEnd: '2026-12-20',
    registrationUrl: 'https://www.alishan-trail.tw',
    description: '在雲海與神木之間奔跑，賽道包含步道與林道。',
    coverUrl: img('cover-city-night'),
    divisions: [{ name: '挑戰組', distanceKm: 21, startTime: '06:00', feeNtd: 1300 }],
    status: 'PENDING',
    source: 'SCHEDULED_CRAWL',
    updatedAt: '2026-10-09T03:02:00+08:00',
  }),
  ev({
    id: 203,
    name: '新竹十八尖山晨跑',
    category: 'ROAD_RUN',
    county: '新竹市',
    district: '東區',
    venue: '十八尖山公園',
    organizer: '新竹市體育會',
    eventDate: '2026-11-30',
    registrationStart: '2026-10-10',
    registrationEnd: '2026-11-15',
    registrationUrl: 'https://www.hsinchu-morning-run.tw',
    description: '清晨在十八尖山的林蔭步道間慢跑。',
    coverUrl: img('cover-meadow'),
    divisions: [{ name: '休閒組', distanceKm: 6, startTime: '06:30', feeNtd: 400 }],
    status: 'PENDING',
    source: 'MANUAL_CRAWL',
    updatedAt: '2026-10-08T16:40:00+08:00',
  }),
  ev({
    id: 204,
    name: '澎湖跨海大橋馬拉松',
    category: 'MARATHON',
    county: '澎湖縣',
    district: '西嶼鄉',
    venue: '跨海大橋西嶼端',
    organizer: '澎湖縣政府',
    eventDate: '2027-03-21',
    registrationStart: '2026-11-01',
    registrationEnd: '2027-02-28',
    registrationUrl: 'https://www.penghu-marathon.tw',
    description: '跑過澎湖跨海大橋，在海風與玄武岩地景中完賽。',
    coverUrl: img('cover-cliffs'),
    divisions: [{ name: '半程馬拉松', distanceKm: 21.0975, startTime: '06:00', feeNtd: 1200 }],
    status: 'PENDING',
    source: 'SCHEDULED_CRAWL',
    updatedAt: '2026-10-08T03:00:00+08:00',
  }),
  ev({
    id: 205,
    name: '台南古都夜跑',
    category: 'ROAD_RUN',
    county: '臺南市',
    district: '中西區',
    venue: '赤崁樓',
    organizer: '臺南市體育總會',
    eventDate: '2026-12-05',
    registrationStart: '2026-09-15',
    registrationEnd: '2026-11-20',
    registrationUrl: 'https://www.tainan-night-run.tw',
    description: '夜晚穿梭府城古蹟。',
    coverUrl: img('cover-cliffs'),
    divisions: [{ name: '休閒組', distanceKm: 5, startTime: '19:00', feeNtd: 500 }],
    status: 'REJECTED',
    source: 'SCHEDULED_CRAWL',
    updatedAt: '2026-10-07T14:22:00+08:00',
  }),
  ev({
    id: 206,
    name: '2026 墾丁海岸路跑',
    category: 'ROAD_RUN',
    county: '屏東縣',
    district: '恆春鎮',
    venue: '墾丁大街',
    organizer: '墾丁國家公園管理處',
    eventDate: '2026-10-04',
    registrationStart: '2026-07-01',
    registrationEnd: '2026-09-15',
    registrationUrl: 'https://www.kenting-coast-run.tw',
    description: '沿著墾丁海岸線奔跑。',
    coverUrl: img('hero-trail'),
    divisions: [{ name: '挑戰組', distanceKm: 10, startTime: '06:30', feeNtd: 800 }],
    status: 'CLOSED',
    source: 'MANUAL_CRAWL',
    updatedAt: '2026-10-05T10:00:00+08:00',
  }),
]

// 後台總覽的爬取紀錄（新的在前）
export const crawlLogs: CrawlLog[] = [
  { id: 55, startedAt: '2026-10-09T15:40:00+08:00', trigger: 'MANUAL', operator: '林管理', status: 'FAILED', fetchedCount: 0, submittedCount: 0, failureReason: '連線逾時，未抓取任何活動' },
  { id: 54, startedAt: '2026-10-09T14:22:00+08:00', trigger: 'MANUAL', operator: '林管理', status: 'SUCCESS', fetchedCount: 2, submittedCount: 2, failureReason: null },
  { id: 53, startedAt: '2026-10-09T03:00:00+08:00', trigger: 'SCHEDULED', operator: null, status: 'SUCCESS', fetchedCount: 4, submittedCount: 4, failureReason: null },
  { id: 52, startedAt: '2026-10-08T16:05:00+08:00', trigger: 'MANUAL', operator: '林管理', status: 'SUCCESS', fetchedCount: 1, submittedCount: 1, failureReason: null },
  { id: 51, startedAt: '2026-10-08T03:00:00+08:00', trigger: 'SCHEDULED', operator: null, status: 'SUCCESS', fetchedCount: 2, submittedCount: 2, failureReason: null },
  { id: 50, startedAt: '2026-10-07T03:00:00+08:00', trigger: 'SCHEDULED', operator: null, status: 'NO_NEW', fetchedCount: 0, submittedCount: 0, failureReason: null },
]
