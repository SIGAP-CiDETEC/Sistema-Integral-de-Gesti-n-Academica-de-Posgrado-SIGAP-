import Link from "next/link";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { Logos } from "@/components/Logos";
import { SolicitarEnlace } from "@/components/recuperar/SolicitarEnlace";

/**
 * ¿Olvidaste tu contraseña? Con el correo configurado en el servidor, SIGAP envía un enlace para restablecerla.
 * Sin correo, la solicitud le aparece al Administrador, que da una temporal que se cambia al entrar.
 */
export default function RecuperarContrasena() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <Logos size={56} />
          <span className="mt-5 flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-primary">
            <KeyRound size={22} />
          </span>
          <h1 className="mt-3 text-xl font-semibold text-gray-900">¿Olvidaste tu contraseña?</h1>
        </div>

        <SolicitarEnlace />

        <div className="mt-5 flex gap-3 rounded-lg bg-indigo-50/70 p-3 text-sm text-gray-700">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-primary" />
          <p>El administrador te dará una contraseña temporal y, al entrar, SIGAP te pedirá crear una nueva.</p>
        </div>
      </div>
      <Link href="/login" className="mt-6 flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
        <ArrowLeft size={15} /> Volver al inicio de sesión
      </Link>
    </div>
  );
}
