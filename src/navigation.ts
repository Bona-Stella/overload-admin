import { useEffect, useState } from "react";

const menus = [
  "dashboard",
  "users",
  "notices",
  "inquiries",
  "operations",
  "audit",
  "admins",
] as const;
export type Menu = (typeof menus)[number];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readRoute(path: string) {
  const parts = path.split("/").filter(Boolean);
  const menu = menus.find((item) => item === parts[0]) || "dashboard";
  const detail =
    parts.length === 2 &&
    (((menu === "users" ||
      menu === "admins" ||
      menu === "notices" ||
      menu === "inquiries") &&
      uuid.test(parts[1])) ||
      (menu === "notices" && parts[1] === "new"))
      ? parts[1]
      : null;
  return { menu, detail };
}

export function useAdminNavigation() {
  const [pathname, setPathname] = useState(location.pathname);
  useEffect(() => {
    function restore() {
      setPathname(location.pathname);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  function navigate(path: string, replace = false) {
    if (location.pathname === path && !location.search) return;
    const state = {
      adminParent: replace ? history.state?.adminParent : location.pathname,
    };
    if (replace) history.replaceState(state, "", path);
    else history.pushState(state, "", path);
    setPathname(path);
  }

  function returnToList(path: string) {
    if (history.state?.adminParent === path) history.back();
    else navigate(path, true);
  }

  return { ...readRoute(pathname), navigate, returnToList };
}
