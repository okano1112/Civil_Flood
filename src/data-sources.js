// ลิงก์หน้าเว็บต้นทางที่ผู้ใช้เปิดดูได้
export const POPNIX_PAGES = {
  home: "https://flood.pop.in.th",
  canalStation: "https://flood.pop.in.th/?s={id}",
  chaoPhraya: "https://flood.pop.in.th/#river",
};

// path ใช้ในแอป ส่วน url คือที่อยู่ JSON ของต้นทาง
export const POPNIX_RELAY_PATH = "/api/popnix";
export const POPNIX_API = {
  overview: { path: "/api_overview.php", url: "https://flood.pop.in.th/api_overview.php" },
  history: { path: "/api_history.php", url: "https://flood.pop.in.th/api_history.php" },
  rain: { path: "/api_rain.php", url: "https://flood.pop.in.th/api_rain.php" },
  river: { path: "/api_river.php", url: "https://flood.pop.in.th/api_river.php" },
  roads: { path: "/api_roads.php", url: "https://flood.pop.in.th/api_roads.php" },
};

export const POPNIX_API_URL_BY_PATH = new Map(
  Object.values(POPNIX_API).map(({ path, url }) => [path, url]),
);

export const POPNIX_RELAY_ROUTE_BY_PATH = new Map(
  Object.entries(POPNIX_API).map(([route, { path }]) => [path, route]),
);

export const POPNIX_PATH_BY_RELAY_ROUTE = new Map(
  [...POPNIX_RELAY_ROUTE_BY_PATH].map(([path, route]) => [route, path]),
);

export const BANGKOK_RAIN = {
  pageUrl: "https://weather.bangkok.go.th/Rain",
  apiUrl: "https://weather.bangkok.go.th/rain/PageMap/GetDataForUpdate",
};

export const OPENSTREETMAP = {
  tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attributionUrl: "https://www.openstreetmap.org/copyright",
  reportUrl: "https://www.openstreetmap.org/fixthemap",
};

export const WINDY = {
  pageUrl: "https://www.windy.com/",
  embedUrl: "https://embed.windy.com/embed.html",
};
