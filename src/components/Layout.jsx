import { useEffect, useSyncExternalStore } from "react";
import { Activity, ChartNoAxesCombined, CloudRain, Droplet, FlaskConical, LayoutGrid, MapPin, Menu, Waves, Wind } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { APP_NAME } from "@/config";
import { Button } from "./ui/button";
import { Sheet, SheetClose } from "./ui/sheet";

const liveLinks = [
  { to: "/", label: "ภาพรวม", icon: LayoutGrid },
  { to: "/water", label: "คลองบางบัว", icon: Activity },
  { to: "/river", label: "แม่น้ำเจ้าพระยา", icon: Waves },
  { to: "/map", label: "แผนที่สถานี", icon: MapPin },
  { to: "/history", label: "ข้อมูลย้อนหลัง", icon: ChartNoAxesCombined },
  { to: "/rainfall", label: "ปริมาณฝน", icon: CloudRain },
  { to: "/wind", label: "แผนที่ลม", icon: Wind },
];
const simulationLink = { to: "/simulation", label: "จำลองน้ำล้น", icon: FlaskConical };
const compactNavigation = "(max-width: 66rem)";

function subscribeToNavigationSize(onChange) {
  const media = window.matchMedia(compactNavigation);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isCompactNavigation() {
  return window.matchMedia(compactNavigation).matches;
}

function NavItem({ item, drawer }) {
  const Icon = item.icon;
  const link = (
    <NavLink to={item.to} end={item.to === "/"} className="nav-link">
      <Icon size={19} aria-hidden="true" /> {item.label}
    </NavLink>
  );
  return drawer ? <SheetClose asChild>{link}</SheetClose> : link;
}

function Navigation({ drawer = false }) {
  return (
    <nav className="navigation" aria-label={drawer ? "เมนูด้านข้าง" : "เมนูหลัก"}>
      <p className="nav-heading">ติดตามสถานการณ์</p>
      {liveLinks.map((item) => <NavItem key={item.to} item={item} drawer={drawer} />)}
      <p className="nav-heading nav-heading-secondary">เครื่องมือ</p>
      <NavItem item={simulationLink} drawer={drawer} />
    </nav>
  );
}

function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-icon"><Droplet size={22} aria-hidden="true" /></span>
      <span><strong>{APP_NAME}</strong><small>ศรีปทุม · บางเขน</small></span>
    </Link>
  );
}

export function Layout({ children }) {
  const { pathname } = useLocation();
  const compact = useSyncExternalStore(subscribeToNavigationSize, isCompactNavigation);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">ข้ามไปยังเนื้อหา</a>
      <aside className="sidebar">
        <Brand />
        <Navigation />
      </aside>
      <div className="workspace">
        <header className="topbar">
          {compact && (
            <Sheet trigger={<Button className="icon-button" aria-label="เปิดเมนู"><Menu size={22} /></Button>}>
              <Navigation drawer />
            </Sheet>
          )}
          <span className="mobile-brand"><Brand /></span>
          <span className="topbar-context">มหาวิทยาลัยศรีปทุม · วิทยาเขตบางเขน</span>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
