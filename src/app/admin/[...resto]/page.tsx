import { notFound } from "next/navigation";

/** Rutas desconocidas del panel: muestra su 404 conservando el menú. */
export default function UnknownAdminPage() {
  notFound();
}
