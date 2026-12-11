import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { apiClient } from '../../services/apiClient';
import type { ProductView } from '../../types';

export interface ProductsState {
  items: ProductView[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

const initialState: ProductsState = { items: [], status: 'idle', error: null };

export const fetchProductsThunk = createAsyncThunk<
  ProductView[],
  void,
  { rejectValue: string }
>('products/fetch', async (_, { rejectWithValue }) => {
  try {
    return await apiClient.listProducts();
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'No fue posible cargar el catálogo.',
    );
  }
});

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProductsThunk.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchProductsThunk.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(fetchProductsThunk.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload ?? 'No fue posible cargar el catálogo.';
      });
  },
});

export const productsReducer = productsSlice.reducer;
export const selectProducts = (state: { products: ProductsState }): ProductView[] =>
  state.products.items;
export const selectProductById =
  (id: string | null) =>
  (state: { products: ProductsState }): ProductView | null =>
    id ? state.products.items.find((item) => item.id === id) ?? null : null;
