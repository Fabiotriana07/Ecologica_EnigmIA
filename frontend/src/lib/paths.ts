export function productPath(product: { id: number; slug: string }) {
  return `/p/${product.id}/${product.slug}`;
}

export function orderPath(code: string) {
  return `/cuenta/pedidos/${code}`;
}

export function adminOrderPath(code: string) {
  return `/admin/pedidos/${code}`;
}

export function adminProductPath(id: number) {
  return `/admin/productos/${id}`;
}
