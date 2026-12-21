import { useEffect, useSyncExternalStore } from "react";
import { Activity,Box, Building2, ChartNoAxesCombined, CloudRain, FlaskConical, LayoutGrid, MapPin, Menu, Send, Settings, SlidersHorizontal, Waves, Wind } from "lucide-react";
import { Link, NavLink, useLocation, useMatch } from "react-router-dom";
import { APP_NAME } from "@/config";
import { useAdminSession } from "@/data/admin";
import { debugPath } from "@/simulation/DebugContext";
import { Button } from "./ui/button";
import { Sheet, SheetClose } from "./ui/sheet";

const liveLinks = [
  { to: "/", label: "ภาพรวม", icon: LayoutGrid },
  { to: "/water", label: "คลองบางบัว", icon: Activity },
  { to: "/river", label: "แม่น้ำเจ้าพระยา", icon: Waves },
  { to: "/map", label: "แผนที่สถานี", icon: MapPin },
  { to: "/campus-3d", label: "โมเดล 3 มิติ SPU", icon: Box },
  { to: "/history", label: "ข้อมูลย้อนหลัง", icon: ChartNoAxesCombined },
  { to: "/rainfall", label: "ปริมาณฝน", icon: CloudRain },
  { to: "/wind", label: "แผนที่ลม", icon: Wind },
  
];
const simulationLink = { to: "/simulation", label: "ระบบสาธิตและ Debug", icon: FlaskConical };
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
    <NavLink to={item.to} end={item.to === "/" || item.to === "/simulation"} className="nav-link">
      <Icon size={19} aria-hidden="true" /> {item.label}
    </NavLink>
  );
  return drawer ? <SheetClose asChild>{link}</SheetClose> : link;
}

function Navigation({ drawer = false, showSimulation }) {
  const inDebug = !!useMatch("/simulation/*") && showSimulation;
  return (
    <nav className="navigation" aria-label={drawer ? "เมนูด้านข้าง" : "เมนูหลัก"}>
      <p className="nav-heading">{inDebug ? "ทดสอบการแสดงผล" : "ติดตามสถานการณ์"}</p>
      {liveLinks.map((item) => (
        <NavItem key={item.to} item={inDebug ? { ...item, to: debugPath(item.to) } : item} drawer={drawer} />
      ))}
      {inDebug ? (
        <>
          <NavItem item={{ to: "/simulation/campus", label: "ผังน้ำท่วม SPU", icon: Building2 }} drawer={drawer} />
          <p className="nav-heading nav-heading-secondary">เครื่องมือทดสอบ</p>
          <NavItem item={{ to: "/simulation/sensors", label: "ค่าเซนเซอร์", icon: SlidersHorizontal }} drawer={drawer} />
          <NavItem item={{ to: "/simulation/line", label: "LINE API", icon: Send }} drawer={drawer} />
        </>
      ) : showSimulation && (
        <>
          <p className="nav-heading nav-heading-secondary">เครื่องมือ</p>
          <NavItem item={simulationLink} drawer={drawer} />
        </>
      )}
      <NavItem item={{ to: "/admin", label: "จัดการระบบ", icon: Settings }} drawer={drawer} />
    </nav>
  );
}

function Brand() {
  const inDebug = useMatch("/simulation/*");
  return (
    <Link to={inDebug ? "/simulation" : "/"} className="brand">
      <img className="brand-logo" src="/bimclub-logo.png" alt="" width={534} height={378} />
      <span><strong>{APP_NAME}</strong><small>ติดตามระดับน้ำ</small></span>
    </Link>
  );
}

export function Layout({ children }) {
  const { pathname } = useLocation();
  const { canSimulate } = useAdminSession("menu");
  const compact = useSyncExternalStore(subscribeToNavigationSize, isCompactNavigation);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">ข้ามไปยังเนื้อหา</a>
      <aside className="sidebar">
        <Brand />
        <Navigation showSimulation={canSimulate} />
      </aside>
      <div className="workspace">
        <header className="topbar">
          {compact && (
            <Sheet trigger={<Button className="icon-button" aria-label="เปิดเมนู"><Menu size={22} /></Button>}>
              <Navigation drawer showSimulation={canSimulate} />
            </Sheet>
          )}
          <span className="mobile-brand"><Brand /></span>
          <span className="topbar-campus" role="img" aria-label="มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน">
            <img src="/spu-logo.png" alt="" width={1113} height={666} />
            <span className="topbar-context">มหาวิทยาลัยศรีปทุม · วิทยาเขตบางเขน</span>
          </span>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
