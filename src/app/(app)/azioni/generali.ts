"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { esci } from "@/lib/auth";
import { COOKIE_TITOLARE } from "@/lib/contesto";

export async function impostaTitolare(id: string) {
  const jar = await cookies();
  if (id) jar.set(COOKIE_TITOLARE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  else jar.delete(COOKIE_TITOLARE);
  revalidatePath("/", "layout");
}

export async function logout() {
  await esci();
  redirect("/login");
}
