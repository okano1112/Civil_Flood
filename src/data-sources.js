// ลิงก์หน้าเว็บต้นทางที่ผู้ใช้เปิดดูได้
export const POPNIX_PAGES = {
  home: "https://flood.pop.in.th",
  canalStation: "https://flood.pop.in.th/?s={id}",
  chaoPhraya: "https://flood.pop.in.th/#river",
};

// path ใช้หลัง /api/popnix บนเว็บ ส่วน url ใช้เชื่อมต่อ POPNIX
// legacyPath รักษาลิงก์ API เดิมและใช้เป็นคีย์ของข้อมูลที่บันทึกไว้ในเบราว์เซอร์
export const POPNIX_RELAY_PATH = "/api/popnix";
export const POPNIX_API = {
  overview: {
    path: "/overview",
    legacyPath: "/api_overview.php",
    url: "https://flood.pop.in.th/api_overview.php",
  },
  history: {
    path: "/history",
    legacyPath: "/api_history.php",
    url: "https://flood.pop.in.th/api_history.php",
  },
  rain: {
    path: "/rain",
    legacyPath: "/api_rain.php",
    url: "https://flood.pop.in.th/api_rain.php",
  },
  river: {
    path: "/river",
    legacyPath: "/api_river.php",
    url: "https://flood.pop.in.th/api_river.php",
  },
  roads: {
    path: "/roads",
    legacyPath: "/api_roads.php",
    url: "https://flood.pop.in.th/api_roads.php",
  },
};

export const BANGKOK_RAIN = {
  pageUrl: "https://weather.bangkok.go.th/Rain",
  apiUrl: "https://weather.bangkok.go.th/rain/PageMap/GetDataForUpdate",
};

export const BANGKOK_WATER_PAGE = "https://weather.bangkok.go.th/water";

export const OPENSTREETMAP = {
  tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attributionUrl: "https://www.openstreetmap.org/copyright",
  reportUrl: "https://www.openstreetmap.org/fixthemap",
};

export const WINDY = {
  pageUrl: "https://www.windy.com/",
  embedUrl: "https://embed.windy.com/embed.html",
};

export function findPopnixEndpoint(path) {
  for (const endpoint of Object.values(POPNIX_API)) {
    if (endpoint.path === path || endpoint.legacyPath === path) return endpoint;
  }
  return undefined;
}
