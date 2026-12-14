"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logos } from "./Logos";
import { NavIcon } from "./NavIcon";
import { NAV, NAV_SERVIDOR, ROLES_DEMO, ROL_LABEL, USUARIO_DEMO, type Rol } from "@/lib/nav";
import { ArrowLeftRight } from "lucide-react";
import { DEMO_ASPIRANTES, MODO_API } from "@/lib/api";
import { cerrarSesion, usePermisos, useSesion } from "@/lib/sesion";
import { permisoDeRuta } from "@/lib/admin/accesos";
import { ID_EN_VIVO, useAspiranteActivo } from "@/lib/aspirante-activo";
import { ASPIRANTES_BASE } from "@/lib/posgrado/datos";
import { useConfigEvaluacion } from "@/lib/evaluacion-config";
import { gruposDeProfesor, useProfesorActual } from "@/lib/profesor";
import { PESTANA_DE_RUTA, usePortal } from "@/lib/portal";
import { useNoLeidasPersonal } from "@/lib/notificaciones-personal";

export function Sidebar({ rol }: { rol: Rol }) {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const permisos = usePermisos();
  // Calificaciones del propedéutico: solo para los profesores que imparten algún grupo
  const { profesor } = useProfesorActual();
  const { materias } = useConfigEvaluacion();
  const sinGrupos = rol === "profesor" && !gruposDeProfesor(profesor?.id ?? "", materias).length;
  // Portal del aspirante con el servidor real: las pestañas se habilitan conforme avanza su proceso
  const portalReal = rol === "aspirante" && MODO_API && !DEMO_ASPIRANTES;
  const { yo } = usePortal(portalReal);
  // Profesores con el servidor real: contador de sus notificaciones
  const noLeidasPersonal = useNoLeidasPersonal(rol === "profesor" && MODO_API);
  // Solo las pestañas que su rol permite (RF-80, menor privilegio)
  const items = (MODO_API && !(DEMO_ASPIRANTES && ROLES_DEMO.includes(rol)) ? (NAV_SERVIDOR[rol] ?? []) : NAV[rol]).filter((i) => {
    if (sinGrupos && i.href === "/profesor/evaluacion") return false;
    if (portalReal) {
      const id = PESTANA_DE_RUTA[i.href];
      return !!id && (id === "inicio" || id === "notificaciones" || !!yo?.pestanas.includes(id));
    }
    const p = permisoDeRuta(i.href);
    return !p || !permisos || permisos.has(p.id);
  });
  const { sesion } = useSesion();
  const personal = sesion && (sesion.rol === rol || sesion.roles?.includes(rol)) ? sesion : null;
  // Portal del aspirante: perfil de ejemplo (p. ej. ASP-2026-050) o el aspirante de este navegador
  const activo = useAspiranteActivo();
  const aspiranteEjemplo = rol === "aspirante" && activo !== ID_EN_VIVO ? ASPIRANTES_BASE.find((a) => a.id === activo) : undefined;

  // La ruta raíz del rol (/aspirante) solo se marca activa si coincide exacto
  const esActivo = (href: string) =>
    href === items[0].href ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Barra superior en móvil (RNF-03 diseño responsivo) */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-navy-900 px-4 py-3 text-white lg:hidden">
        <span className="font-semibold">SIGAP</span>
        <button
          onClick={() => setAbierto(true)}
          aria-label="Abrir menú"
          className="rounded-md p-1 hover:bg-white/10"
        >
          <Menu size={22} />
        </button>
      </div>

      {abierto && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setAbierto(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col overflow-y-auto overscroll-contain bg-navy-900 px-4 py-6 text-white transition-transform [scrollbar-width:thin] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          abierto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <button
          onClick={() => setAbierto(false)}
          aria-label="Cerrar menú"
          className="absolute right-3 top-3 rounded-md p-1 hover:bg-white/10 lg:hidden"
        >
          <X size={20} />
        </button>

        <Logos size={44} onDark className="shrink-0 self-start" />

        <div className="mt-4">
          <p className="text-lg font-semibold leading-tight">SIGAP</p>
          <p className="text-[11px] tracking-wide text-white/60">CIDETEC · IPN</p>
        </div>

        <span className="mt-4 self-start rounded-full bg-guinda-soft px-3 py-0.5 text-xs font-medium text-guinda">
          {ROL_LABEL[rol]}
        </span>

        <nav className="mt-6 mb-4 flex shrink-0 flex-col gap-1">
          {items.map((item) => {
            const activo = esActivo(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setAbierto(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  activo
                    ? "bg-primary font-medium text-white"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                <NavIcon name={item.icon} size={17} />
                {item.label}
                {portalReal && item.href === "/aspirante/notificaciones" && !!yo?.noLeidas && (
                  <span className="ml-auto rounded-full bg-guinda px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">{yo.noLeidas}</span>
                )}
                {item.href === "/profesor/notificaciones" && noLeidasPersonal > 0 && (
                  <span className="ml-auto rounded-full bg-guinda px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">{noLeidasPersonal}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* La misma cuenta atiende otras áreas (p. ej. profesora y Subdirección): cambiar de sesión sin volver a entrar */}
        {personal?.roles && personal.roles.length > 1 && (
          <div className="mb-4 shrink-0 rounded-lg border border-white/15 p-2">
            <p className="px-1 pb-1 text-[11px] uppercase tracking-wide text-white/50">También eres</p>
            {personal.roles
              .filter((r) => r !== rol)
              .map((r) => (
                <Link
                  key={r}
                  href={`/${r}`}
                  onClick={() => setAbierto(false)}
                  className="flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium text-white hover:bg-white/10"
                >
                  <ArrowLeftRight size={16} /> {ROL_LABEL[r]}
                </Link>
              ))}
          </div>
        )}

        <div className="mt-auto shrink-0 border-t border-white/10 pt-4">
          <p className="text-sm">{personal?.nombre ?? aspiranteEjemplo?.nombre ?? USUARIO_DEMO[rol]}</p>
          {aspiranteEjemplo && <p className="truncate text-[11px] text-white/60">{aspiranteEjemplo.id} · perfil de ejemplo</p>}
          {personal && <p className="truncate text-[11px] text-white/60">{personal.puesto}</p>}
          {personal && !/sigap\.local$/.test(personal.correo) && <p className="truncate text-[11px] text-white/60">{personal.correo}</p>}
          <p className="text-xs text-white/60">
            Sesión segura ·{" "}
            <Link href={personal ? "/login" : "/"} onClick={() => personal && cerrarSesion()} className="underline-offset-2 hover:underline">
              Cerrar sesión
            </Link>
          </p>
        </div>
      </aside>
    </>
  );
}
