import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { HashRouter, Route, Routes } from 'react-router';
import { DbProvider } from './DbContext';
import { Layout } from './Layout';
import { HomeScreen } from './screens/HomeScreen';
import { ExpenseScreen, IncomeScreen } from './screens/ExpenseScreen';
import { TaxScreen } from './screens/TaxScreen';
import { TaxSalaryScreen } from './screens/TaxSalaryScreen';
import { TaxDeductionScreen } from './screens/TaxDeductionScreen';
import { TransferScreen } from './screens/TransferScreen';
import { CardScreen } from './screens/CardScreen';
import { BackupScreen } from './screens/BackupScreen';
import { AccountsScreen } from './screens/AccountsScreen';
import { AccountEditScreen } from './screens/AccountEditScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { BillsScreen } from './screens/BillsScreen';
import { AddBillScreen } from './screens/AddBillScreen';
import { BillDetailScreen } from './screens/BillDetailScreen';
import { BudgetListScreen } from './screens/BudgetListScreen';
import { BudgetEditScreen } from './screens/BudgetEditScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { NewGoalScreen } from './screens/NewGoalScreen';
import { GoalDetailScreen } from './screens/GoalDetailScreen';
import { RecurringScreen } from './screens/RecurringScreen';
import { RecurringEditScreen } from './screens/RecurringEditScreen';
export function App() {
    return (_jsx(DbProvider, { children: _jsx(HashRouter, { children: _jsx(Routes, { children: _jsxs(Route, { element: _jsx(Layout, {}), children: [_jsx(Route, { index: true, element: _jsx(HomeScreen, {}) }), _jsx(Route, { path: "gasto", element: _jsx(ExpenseScreen, {}) }), _jsx(Route, { path: "ingreso", element: _jsx(IncomeScreen, {}) }), _jsx(Route, { path: "impuestos", element: _jsx(TaxScreen, {}) }), _jsx(Route, { path: "impuestos/sueldo", element: _jsx(TaxSalaryScreen, {}) }), _jsx(Route, { path: "impuestos/deduccion", element: _jsx(TaxDeductionScreen, {}) }), _jsx(Route, { path: "respaldo", element: _jsx(BackupScreen, {}) }), _jsx(Route, { path: "tarjeta/:id", element: _jsx(CardScreen, {}) }), _jsx(Route, { path: "mover", element: _jsx(TransferScreen, {}) }), _jsx(Route, { path: "cuentas", element: _jsx(AccountsScreen, {}) }), _jsx(Route, { path: "cuentas/nueva", element: _jsx(AccountEditScreen, {}) }), _jsx(Route, { path: "cuentas/:id", element: _jsx(AccountEditScreen, {}) }), _jsx(Route, { path: "recibos", element: _jsx(BillsScreen, {}) }), _jsx(Route, { path: "recibos/nuevo", element: _jsx(AddBillScreen, {}) }), _jsx(Route, { path: "recibos/:id", element: _jsx(BillDetailScreen, {}) }), _jsx(Route, { path: "metas", element: _jsx(GoalsScreen, {}) }), _jsx(Route, { path: "metas/nueva", element: _jsx(NewGoalScreen, {}) }), _jsx(Route, { path: "metas/:id", element: _jsx(GoalDetailScreen, {}) }), _jsx(Route, { path: "fijos", element: _jsx(RecurringScreen, {}) }), _jsx(Route, { path: "fijos/nuevo", element: _jsx(RecurringEditScreen, {}) }), _jsx(Route, { path: "fijos/:id", element: _jsx(RecurringEditScreen, {}) }), _jsx(Route, { path: "resumen", element: _jsx(SummaryScreen, {}) }), _jsx(Route, { path: "presupuesto", element: _jsx(BudgetListScreen, {}) }), _jsx(Route, { path: "presupuesto/:categoryId", element: _jsx(BudgetEditScreen, {}) })] }) }) }) }));
}
