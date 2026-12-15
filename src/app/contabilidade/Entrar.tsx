"use client";

import { signIn, signOut } from "next-auth/react";
import { FaTwitch } from "react-icons/fa";
import { Lock } from "lucide-react";

/** Tela de quem ainda não entrou (ou entrou com uma conta sem acesso). */
export default function Entrar({ negado }: { negado: boolean }) {
  return (
    <div className="ct -mt-20 min-h-svh grid place-items-center px-5" translate="no">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center">
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent-2)]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="ct-title text-2xl">Contabilidade</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {negado ? "Essa conta não tem acesso a essa área." : "Área privada. Entre com a sua conta da Twitch."}
        </p>
        {negado ? (
          <button onClick={() => signOut({ callbackUrl: "/contabilidade" })} className="ct-btn mt-6 w-full">
            Sair e entrar com outra conta
          </button>
        ) : (
          <button onClick={() => signIn("twitch", { callbackUrl: "/contabilidade" })} className="ct-btn mt-6 w-full">
            <FaTwitch className="h-4 w-4" /> Entrar com a Twitch
          </button>
        )}
      </div>
    </div>
  );
}
