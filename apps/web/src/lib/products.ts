import { useQuery } from '@tanstack/react-query';
import { getProducts } from '@/api/client';

export const useProducts = () => useQuery({ queryKey: ['products'], queryFn: getProducts });
