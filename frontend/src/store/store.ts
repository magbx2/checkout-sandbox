import { persistStore } from 'redux-persist';
import { createAppStore, type RootState } from './createStore';

export const store = createAppStore();
export const persistor = persistStore(store);

export type { RootState };
export type AppDispatch = typeof store.dispatch;
export type AppStore = typeof store;
