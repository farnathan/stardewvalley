import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { meta } from "../data/index.ts";
import { useAppState } from "../db/AppState.tsx";
import { PlayerSwitcher } from "./PlayerSwitcher.tsx";
import {
  BookIcon,
  CalendarIcon,
  CloseIcon,
  FishIcon,
  GridIcon,
  HammerIcon,
  MapIcon,
  JarIcon,
  CartIcon,
  GearIcon,
  MenuIcon,
  PackageIcon,
  PeopleIcon,
  SearchIcon,
  SproutIcon,
  StarIcon,
  SunIcon,
} from "./icons.tsx";

/** Barra inferior: os 5 destinos mais usados. O resto fica no menu "Mais". */
const PRIMARY = [
  { to: "/", label: "Hoje", Icon: SunIcon, end: true },
  { to: "/pacotes", label: "Pacotes", Icon: PackageIcon },
  { to: "/aldeoes", label: "Aldeões", Icon: PeopleIcon },
  { to: "/calendario", label: "Calendário", Icon: CalendarIcon },
  { to: "/buscar", label: "Buscar", Icon: SearchIcon },
];

const MORE = [
  { to: "/cultivos", label: "Cultivos", Icon: SproutIcon },
  { to: "/guia", label: "Guia de layout", Icon: GridIcon },
  { to: "/ferramentas", label: "Ferramentas", Icon: HammerIcon },
  { to: "/compras", label: "Lista de compras", Icon: CartIcon },
  { to: "/barril", label: "Barril ou jarra", Icon: JarIcon },
  { to: "/areas", label: "Áreas", Icon: MapIcon },
  { to: "/peixes", label: "Peixes", Icon: FishIcon },
  { to: "/colecoes", label: "Coleções", Icon: BookIcon },
  { to: "/perfeicao", label: "Perfeição", Icon: StarIcon },
  { to: "/config", label: "Configurações", Icon: GearIcon },
];

export function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { farm } = useAppState();
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-leaf px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-cream shadow-md">
        <NavLink to="/" className="min-w-0 truncate text-lg font-extrabold tracking-tight">
          {farm.name}
        </NavLink>
        <PlayerSwitcher />
      </header>

      <main className="flex-1 px-4 pb-28 pt-5">
        <Outlet />
      </main>

      <footer className="px-4 pb-28 text-center text-xs text-soil-light">
        Dados do jogo {meta.gameVersion} da{" "}
        <a className="underline" href="https://stardewvalleywiki.com" target="_blank" rel="noreferrer">
          Stardew Valley Wiki
        </a>
        , licença{" "}
        <a className="underline" href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noreferrer">
          CC BY-NC-SA 3.0
        </a>
        . Imagens do jogo © ConcernedApe, carregadas da wiki. Site pessoal, sem fins comerciais. Stardew Valley é da
        ConcernedApe.
      </footer>

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-soil/15 bg-parchment/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-6">
          {PRIMARY.map(({ to, label, Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[0.7rem] font-semibold ${
                    isActive ? "text-leaf" : "text-soil-light"
                  }`
                }
              >
                <Icon className="h-6 w-6" />
                {label}
              </NavLink>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-2 text-[0.7rem] font-semibold text-soil-light"
            >
              <MenuIcon className="h-6 w-6" />
              Mais
            </button>
          </li>
        </ul>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-bark/40" onClick={() => setMenuOpen(false)}>
          <div
            role="dialog"
            aria-label="Mais opções"
            className="mx-auto w-full max-w-2xl rounded-t-3xl bg-parchment p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-bold text-leaf-dark">Mais</h2>
              <button type="button" onClick={() => setMenuOpen(false)} className="rounded-full p-2" aria-label="Fechar">
                <CloseIcon className="h-6 w-6" />
              </button>
            </div>
            <ul className="grid grid-cols-2 gap-2">
              {MORE.map(({ to, label, Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className="flex min-h-14 items-center gap-3 rounded-2xl bg-cream px-4 py-3 font-semibold text-soil"
                  >
                    <Icon className="h-6 w-6 shrink-0 text-leaf" />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
