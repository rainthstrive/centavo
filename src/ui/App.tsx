import { HashRouter, Route, Routes } from 'react-router';
import { DbProvider } from './DbContext';
import { ToolsProvider } from './ToolsContext';
import { Layout } from './Layout';
import { useAmountsHidden } from './privacy';
import { LockGate } from './LockGate';
import { AppError, ErrorBoundary } from './ScreenGuard';
import { HomeScreen } from './screens/HomeScreen';
import { EditMovementScreen, ExpenseScreen, IncomeScreen } from './screens/ExpenseScreen';
import { TaxScreen } from './screens/TaxScreen';
import { TaxSalaryScreen } from './screens/TaxSalaryScreen';
import { TaxDeductionScreen } from './screens/TaxDeductionScreen';
import { TransferScreen } from './screens/TransferScreen';
import { CardScreen } from './screens/CardScreen';
import { BackupScreen } from './screens/BackupScreen';
import { AccountsScreen } from './screens/AccountsScreen';
import { AccountEditScreen } from './screens/AccountEditScreen';
import { MovementsScreen } from './screens/MovementsScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { BillsScreen } from './screens/BillsScreen';
import { AddBillScreen } from './screens/AddBillScreen';
import { BillDetailScreen } from './screens/BillDetailScreen';
import { BudgetListScreen } from './screens/BudgetListScreen';
import { BudgetEditScreen } from './screens/BudgetEditScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { NewGoalScreen } from './screens/NewGoalScreen';
import { GoalDetailScreen } from './screens/GoalDetailScreen';
import { CsvScreen } from './screens/CsvScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { RecurringScreen } from './screens/RecurringScreen';
import { RecurringEditScreen } from './screens/RecurringEditScreen';
import { ForecastScreen } from './screens/ForecastScreen';
import { InvestmentScreen } from './screens/InvestmentScreen';
import { WealthScreen } from './screens/WealthScreen';
import { InvoiceScreen } from './screens/InvoiceScreen';
import { TaxWorksheetScreen } from './screens/TaxWorksheetScreen';
import { MoreScreen } from './screens/MoreScreen';
import { CategoriesScreen } from './screens/CategoriesScreen';
import { CategoryEditScreen } from './screens/CategoryEditScreen';
import { ToolsScreen } from './screens/ToolsScreen';

/**
 * Raíz de la interfaz: abre la base (DbProvider) y define qué pantalla corresponde a cada ruta.
 * Se usa HashRouter (rutas como `#/gasto`) porque la app se sirve desde archivos locales en el teléfono,
 * sin servidor que entienda rutas. Todas las pantallas van dentro de `Layout`, que pone el menú de abajo.
 */

/** Componente principal. Para agregar una pantalla: créala en `screens/` y registra aquí su ruta. */
export function App() {
  // Al tocar el ojo se vuelve a pintar todo desde aquí, y así cada pantalla escribe sus cantidades otra vez.
  useAmountsHidden();
  return (
    <ErrorBoundary fallback={() => <AppError />}>
    <DbProvider>
      <LockGate>
      <ToolsProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomeScreen />} />
            <Route path="gasto" element={<ExpenseScreen />} />
            <Route path="ingreso" element={<IncomeScreen />} />
            <Route path="impuestos" element={<TaxScreen />} />
            <Route path="impuestos/sueldo" element={<TaxSalaryScreen />} />
            <Route path="impuestos/deduccion" element={<TaxDeductionScreen />} />
            <Route path="impuestos/factura" element={<InvoiceScreen />} />
            <Route path="impuestos/hoja" element={<TaxWorksheetScreen />} />
            <Route path="mas" element={<MoreScreen />} />
            <Route path="mas/herramientas" element={<ToolsScreen />} />
            <Route path="categorias" element={<CategoriesScreen />} />
            <Route path="categorias/nueva" element={<CategoryEditScreen />} />
            <Route path="categorias/:id" element={<CategoryEditScreen />} />
            <Route path="respaldo" element={<BackupScreen />} />
            <Route path="tarjeta/:id" element={<CardScreen />} />
            <Route path="mover" element={<TransferScreen />} />
            <Route path="cuentas" element={<AccountsScreen />} />
            <Route path="cuentas/nueva" element={<AccountEditScreen />} />
            <Route path="cuentas/:id" element={<AccountEditScreen />} />
            <Route path="inversion/:id" element={<InvestmentScreen />} />
            <Route path="patrimonio" element={<WealthScreen />} />
            <Route path="recibos" element={<BillsScreen />} />
            <Route path="recibos/nuevo" element={<AddBillScreen />} />
            <Route path="recibos/:id" element={<BillDetailScreen />} />
            <Route path="metas" element={<GoalsScreen />} />
            <Route path="metas/nueva" element={<NewGoalScreen />} />
            <Route path="metas/:id" element={<GoalDetailScreen />} />
            <Route path="csv" element={<CsvScreen />} />
            <Route path="bienvenida" element={<OnboardingScreen />} />
            <Route path="fijos" element={<RecurringScreen />} />
            <Route path="fijos/nuevo" element={<RecurringEditScreen />} />
            <Route path="fijos/:id" element={<RecurringEditScreen />} />
            <Route path="prevision" element={<ForecastScreen />} />
            <Route path="resumen" element={<SummaryScreen />} />
            <Route path="movimientos" element={<MovementsScreen />} />
            <Route path="movimientos/:id" element={<EditMovementScreen />} />
            <Route path="presupuesto" element={<BudgetListScreen />} />
            <Route path="presupuesto/:categoryId" element={<BudgetEditScreen />} />
          </Route>
        </Routes>
      </HashRouter>
      </ToolsProvider>
      </LockGate>
    </DbProvider>
    </ErrorBoundary>
  );
}
