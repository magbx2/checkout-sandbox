import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface UiState {
  isDetailsModalOpen: boolean;
  isSummaryBackdropOpen: boolean;
  globalBannerError: string | null;
}

const initialState: UiState = {
  isDetailsModalOpen: false,
  isSummaryBackdropOpen: false,
  globalBannerError: null,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    openDetailsModal: (state) => {
      state.isDetailsModalOpen = true;
    },
    closeDetailsModal: (state) => {
      state.isDetailsModalOpen = false;
    },
    openSummaryBackdrop: (state) => {
      state.isSummaryBackdropOpen = true;
    },
    closeSummaryBackdrop: (state) => {
      state.isSummaryBackdropOpen = false;
    },
    setBannerError: (state, action: PayloadAction<string | null>) => {
      state.globalBannerError = action.payload;
    },
  },
});

export const uiActions = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
