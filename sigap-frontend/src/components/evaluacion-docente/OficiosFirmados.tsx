"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, Loader2, Trash2, UserRoundCheck } from "lucide-react";
import { ArchivoServidor } from "@/components/ArchivoServidor";
import { Aviso, Tarjeta, inputBase } from "@/components/posgrado/ui";
import { notificar } from "@/lib/avisos-ui";
import { leerOficios, quitarOficio, subirOficio, vincularOficio, type ListaOficios } from "@/lib/evaluacion-docente/oficios";

const fecha = (s: string) => new Date(s).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
const chico = "inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50";

/**
 * Oficios firmados de la evaluación docente: Subdirección (o Posgrado) sube el PDF firmado de cada docente y SIGAP se
 * lo muestra en su sesión de profesor. La cuenta se propone por nombre; si no coincide, se elige a mano.
 */
export function OficiosFirmados({ periodo }: { periodo: string }) {
  const [lista, setLista] = useState<ListaOficios | null>(null);
  const [error, setError] = useState("");
  const [cuentas, setCuentas] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState("");
  const archivo = useRef<HTMLInputElement>(null);
  const destino = useRef<string>("");

  useEffect(() => {
    leerOficios(periodo)
      .then(setLista)
      .catch((e: Error) => setError(e.message));
  }, [periodo]);

  if (error)
    return (
      <Aviso tono="error" titulo="No se pudieron cargar los oficios firmados">
        {error}
      </Aviso>
    );
  if (!lista)
    return (
      <p className="flex items-center gap-2 text-sm text-gray-500">
        <Loader2 size={15} className="animate-spin" /> Cargando oficios firmados…
      </p>
    );

  const cuentaDe = (clave: string, actual: string | null) => (clave in cuentas ? cuentas[clave] : (actual ?? ""));
  const nombreCuenta = (id: string) => lista.profesores.find((p) => p.id === id)?.nombre;
  const hacer = async (clave: string, f: () => Promise<ListaOficios>, ok: string) => {
    setOcupado(clave);
    try {
      setLista(await f());
      setCuentas((c) => {
        const n = { ...c };
        delete n[clave];
        return n;
      });
      notificar(ok, "exito");
    } catch (e) {
      notificar(e instanceof Error ? e.message : "No se pudo completar");
    } finally {
      setOcupado("");
    }
  };
  const subidos = lista.docentes.filter((d) => d.oficio).length;
  const visibles = lista.docentes.filter((d) => d.oficio && d.profesorId).length;

  return (
    <Tarjeta titulo={`Oficios firmados (${subidos} de ${lista.docentes.length} subidos)`}>
      <p className="mb-3 text-xs text-gray-500">
        Descarga el oficio de cada docente con el botón «Informe», fírmalo y súbelo aquí en PDF. El docente lo ve en su sesión de SIGAP («Mi evaluación docente») si está vinculado a su cuenta de
        profesor; la cuenta se propone por nombre y puedes cambiarla. {visibles} oficio(s) ya los pueden ver sus docentes.
      </p>
      <input
        ref={archivo}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          const d = lista.docentes.find((x) => x.clave === destino.current);
          if (!f || !d) return;
          void hacer(d.clave, () => subirOficio(periodo, d.clave, cuentaDe(d.clave, d.profesorId) || null, f), `Oficio de ${d.nombre} subido.`);
        }}
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="py-2 pr-2 font-medium">Docente</th>
              <th className="py-2 pr-2 font-medium">Cuenta en SIGAP que lo verá</th>
              <th className="py-2 text-right font-medium">Oficio firmado</th>
            </tr>
          </thead>
          <tbody>
            {lista.docentes.map((d) => {
              const cuenta = cuentaDe(d.clave, d.profesorId);
              return (
                <tr key={d.clave} className="border-b border-gray-100">
                  <td className="py-2 pr-2 text-gray-900">{d.nombre}</td>
                  <td className="py-2 pr-2">
                    <select
                      value={cuenta}
                      disabled={ocupado === d.clave}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (d.oficio) void hacer(d.clave, () => vincularOficio(periodo, d.oficio!.id, v || null), v ? `Ahora lo ve ${nombreCuenta(v)}.` : "El oficio ya no se muestra a ninguna cuenta.");
                        else setCuentas((c) => ({ ...c, [d.clave]: v }));
                      }}
                      className={`${inputBase} max-w-xs text-xs`}
                      aria-label={`Cuenta de ${d.nombre}`}
                    >
                      <option value="">Sin cuenta (no se le muestra)</option>
                      {lista.profesores.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                    </select>
                    {cuenta && d.oficio && (
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-emerald-700">
                        <UserRoundCheck size={12} /> Lo ve en su sesión
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {ocupado === d.clave && <Loader2 size={14} className="animate-spin text-gray-400" />}
                      {d.oficio ? (
                        <>
                          <span className="text-xs text-gray-500" title={`Subido por ${d.oficio.subidoPor}`}>
                            {fecha(d.oficio.subidoEn)}
                          </span>
                          <ArchivoServidor ruta={`/evaluacion-docente/oficios/${d.oficio.id}/archivo`} texto="Ver" className={chico} />
                          <button
                            type="button"
                            disabled={!!ocupado}
                            onClick={() => {
                              destino.current = d.clave;
                              archivo.current?.click();
                            }}
                            className={chico}
                          >
                            <FileUp size={13} /> Reemplazar
                          </button>
                          <button
                            type="button"
                            disabled={!!ocupado}
                            onClick={() => window.confirm(`¿Quitar el oficio firmado de ${d.nombre}? Ya no lo verá en su sesión.`) && void hacer(d.clave, () => quitarOficio(periodo, d.oficio!.id), "Oficio quitado.")}
                            className={chico}
                            title="Quitar"
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!!ocupado}
                          onClick={() => {
                            destino.current = d.clave;
                            archivo.current?.click();
                          }}
                          className={`${chico} border-primary/40 text-primary`}
                        >
                          <FileUp size={13} /> Subir PDF firmado
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Tarjeta>
  );
}
