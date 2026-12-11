import { HashRouter, Route, Routes } from 'react-router';
import { DbProvider } from './DbContext';
import { Layout } from './Layout';
import { HomeScreen } from './screens/HomeScreen';
import { ExpenseScreen } from './screens/ExpenseScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { ComingSoonScreen } from './screens/ComingSoonScreen';
import { BillsScreen } from './screens/BillsScreen';
import { AddBillScreen } from './screens/AddBillScreen';
import { BillDetailScreen } from './screens/BillDetailScreen';

export function App() {
  return (
    <DbProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomeScreen />} />
            <Route path="gasto" element={<ExpenseScreen />} />
            <Route path="recibos" element={<BillsScreen />} />
            <Route path="recibos/nuevo" element={<AddBillScreen />} />
            <Route path="recibos/:id" element={<BillDetailScreen />} />
            <Route path="metas" element={<ComingSoonScreen text="soon.goals" />} />
            <Route path="resumen" element={<SummaryScreen />} />
          </Route>
        </Routes>
      </HashRouter>
    </DbProvider>
  );
}
