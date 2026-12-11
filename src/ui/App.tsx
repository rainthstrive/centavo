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
import { BudgetListScreen } from './screens/BudgetListScreen';
import { BudgetEditScreen } from './screens/BudgetEditScreen';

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
            <Route path="presupuesto" element={<BudgetListScreen />} />
            <Route path="presupuesto/:categoryId" element={<BudgetEditScreen />} />
          </Route>
        </Routes>
      </HashRouter>
    </DbProvider>
  );
}
