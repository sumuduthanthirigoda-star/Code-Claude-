import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export interface Product {
  id: string;
  title: string;
  price: number | null;
  image_url: string | null;
}

export function useProducts(connectionIds: string[]) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const idsRef = useRef(connectionIds);
  idsRef.current = connectionIds;

  const refresh = useCallback(async () => {
    const ids = idsRef.current;
    if (ids.length === 0) {
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('products')
      .select('id, title, price, image_url')
      .in('connection_id', ids)
      .order('synced_at', { ascending: false });

    if (!error) setProducts(data ?? []);
    setLoading(false);
  }, []);

  const key = connectionIds.join(',');

  useEffect(() => {
    refresh();
  }, [key, refresh]);

  return { products, loading, refresh };
}
