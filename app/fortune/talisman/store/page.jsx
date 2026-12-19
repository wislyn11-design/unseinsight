import { redirect } from "next/navigation";

export default function LegacyTalismanStoreRedirect() {
  redirect("/store");
}