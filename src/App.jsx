import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  Bell,
  ArrowLeftRight,
  Briefcase,
  CalendarDays,
  Car,
  ChevronDown,
  CircleDollarSign,
  CreditCard,
  Gamepad2,
  Heart,
  House,
  LayoutDashboard,
  Plus,
  Download,
  FileUp,
  Pencil,
  Eye,
  Package,
  PiggyBank,
  ReceiptText,
  Repeat2,
  Search,
  Settings,
  ShoppingBag,
  Target,
  Trash2,
  Upload,
  Utensils,
  WalletCards,
  X,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './App.css'

const VND = new Intl.NumberFormat('vi-VN')
const today = new Date()
const todayString = toDateInput(today)
const monthStart = `${todayString.slice(0, 7)}-01`

const categoryMeta = {
  'Ăn uống': { color: '#f59e0b', icon: Utensils },
  'Di chuyển': { color: '#0ea5e9', icon: Car },
  'Nhà ở': { color: '#4f46e5', icon: House },
  'Mua sắm': { color: '#db2777', icon: ShoppingBag },
  'Giải trí': { color: '#7c3aed', icon: Gamepad2 },
  'Sức khỏe': { color: '#e5484d', icon: Heart },
  'Thu nhập': { color: '#059669', icon: Briefcase },
  'Khác': { color: '#64748b', icon: Package },
  'Chuyển tiền': { color: '#64748b', icon: ArrowLeftRight },
}

function getCategoryMeta(category) {
  return categoryMeta[category] || { color: '#64748b', icon: Package }
}

function CategoryGlyph({ category, size = 16 }) {
  const Icon = getCategoryMeta(category).icon
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />
}

function readStore(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) : fallback
  } catch {
    return fallback
  }
}

function normalizeMonthlyPlans(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.entries(value).reduce((plans, [month, plan]) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !plan || typeof plan !== 'object' || Array.isArray(plan)) return plans
    const income = Number(plan.income)
    const savings = Number(plan.savings)
    plans[month] = {
      income: Number.isFinite(income) && income >= 0 ? income : '',
      savings: Number.isFinite(savings) && savings >= 0 ? savings : '',
    }
    return plans
  }, {})
}

function getSourceMovement(transactions, sourceName) {
  return transactions.reduce((total, transaction) => {
    if (transaction.type === 'transfer') {
      if (transaction.source === sourceName) return total - Number(transaction.amount)
      if (transaction.targetSource === sourceName) return total + Number(transaction.amount)
      return total
    }
    if (transaction.source !== sourceName) return total
    return total + (transaction.type === 'income' ? Number(transaction.amount) : -Number(transaction.amount))
  }, 0)
}

function App() {
  const [activeNav, setActiveNav] = useState('Tổng quan')
  const [transactions, setTransactions] = useState(() => readStore('transactions', []))
  const [sources, setSources] = useState(() => {
    const storedSources = readStore('sources', [])
    return storedSources.map((source) => source.ledgerVersion === 1
      ? source
      : { ...source, openingBalance: Number(source.balance) || 0, openingDate: todayString, ledgerVersion: 1 })
  })
  const [recurring, setRecurring] = useState(() => readStore('recurring', []))
  const [customCategories, setCustomCategories] = useState(() => readStore('customCategories', []))
  const [goals, setGoals] = useState(() => readStore('goals', []))
  const [budget, setBudget] = useState(() => readStore('budget', 8000000))
  const [categoryBudgets, setCategoryBudgets] = useState(() => readStore('categoryBudgets', {}))
  const [monthlyPlans, setMonthlyPlans] = useState(() => normalizeMonthlyPlans(readStore('monthlyPlans', {})))
  const [modal, setModal] = useState(null)
  const [transactionType, setTransactionType] = useState('expense')
  const [transactionToEdit, setTransactionToEdit] = useState(null)
  const [sourceToEdit, setSourceToEdit] = useState(null)
  const [goalToUpdate, setGoalToUpdate] = useState(null)
  const [csvData, setCsvData] = useState(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('Tất cả')
  const [dateFrom, setDateFrom] = useState(monthStart)
  const [dateTo, setDateTo] = useState(todayString)
  const [importMessage, setImportMessage] = useState('')
  const [importError, setImportError] = useState(false)
  const importRef = useRef(null)
  const csvImportRef = useRef(null)
  const generatedRef = useRef(new Set())

  useEffect(() => localStorage.setItem('sources', JSON.stringify(sources)), [sources])
  useEffect(() => localStorage.setItem('transactions', JSON.stringify(transactions)), [transactions])
  useEffect(() => localStorage.setItem('recurring', JSON.stringify(recurring)), [recurring])
  useEffect(() => localStorage.setItem('customCategories', JSON.stringify(customCategories)), [customCategories])
  useEffect(() => localStorage.setItem('goals', JSON.stringify(goals)), [goals])
  useEffect(() => localStorage.setItem('budget', JSON.stringify(budget)), [budget])
  useEffect(() => localStorage.setItem('categoryBudgets', JSON.stringify(categoryBudgets)), [categoryBudgets])
  useEffect(() => localStorage.setItem('monthlyPlans', JSON.stringify(monthlyPlans)), [monthlyPlans])

  useEffect(() => {
    const now = new Date()
    const currentMonth = todayString.slice(0, 7)
    const dueItems = recurring.filter((item) => item.active && item.day <= now.getDate())
    const newTransactions = dueItems.flatMap((item) => {
      const dedupeKey = `${item.id}-${currentMonth}`
      if (generatedRef.current.has(dedupeKey) || (item.generatedMonths || []).includes(currentMonth)) return []
      generatedRef.current.add(dedupeKey)
      const dueDate = `${currentMonth}-${String(item.day).padStart(2, '0')}`
      const source = sources.find((entry) => entry.name === item.source)
      if (!source || (source.openingDate && dueDate < source.openingDate)) return []
      return [{
        id: `recurring-${dedupeKey}`,
        title: item.name,
        category: item.category,
        amount: Number(item.amount),
        date: dueDate,
        type: 'expense',
        source: item.source || sources[0]?.name || 'Ví tiền mặt',
        recurringId: item.id,
        recurringMonth: currentMonth,
      }]
    })
    if (newTransactions.length) {
      setTransactions((items) => [...newTransactions.filter((t) => !items.some((item) => item.id === t.id)), ...items])
    }
    if (dueItems.length) {
      setRecurring((items) => {
        let changed = false
        const nextItems = items.map((item) => {
          if (!dueItems.some((due) => due.id === item.id) || (item.generatedMonths || []).includes(currentMonth)) return item
          changed = true
          return { ...item, generatedMonths: [...(item.generatedMonths || []), currentMonth] }
        })
        return changed ? nextItems : items
      })
    }
  }, [recurring, sources])

  const sourcesWithBalances = useMemo(() => sources.map((source) => ({
    ...source,
    balance: Number(source.openingBalance ?? source.balance ?? 0) + getSourceMovement(
      transactions.filter((transaction) => !source.openingDate || transaction.date >= source.openingDate),
      source.name,
    ),
  })), [sources, transactions])
  const currentMonthTransactions = useMemo(
    () => transactions.filter((t) => t.date?.slice(0, 7) === todayString.slice(0, 7)),
    [transactions],
  )
  const expense = currentMonthTransactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0)
  const income = currentMonthTransactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0)
  const totalBalance = sourcesWithBalances.reduce((sum, s) => sum + s.balance, 0)
  const budgetPercent = budget ? Math.min((expense / budget) * 100, 100) : 0
  const currentMonth = todayString.slice(0, 7)
  const savedMonthlyPlan = monthlyPlans[currentMonth]
  const monthlyPlan = savedMonthlyPlan && typeof savedMonthlyPlan === 'object' && !Array.isArray(savedMonthlyPlan)
    ? savedMonthlyPlan
    : { income: '', savings: '' }
  const categories = useMemo(() => [...new Set([
    ...Object.keys(categoryMeta).filter((category) => category !== 'Chuyển tiền'),
    ...customCategories,
  ])], [customCategories])
  const categoryOptions = useMemo(() => [...categories, 'Chuyển tiền'], [categories])
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const upcomingRecurring = recurring.filter((item) => item.active
    && item.day > today.getDate()
    && item.day <= daysInMonth
    && !(item.generatedMonths || []).includes(todayString.slice(0, 7)))
  const projectedExpense = Math.round(
    expense + (expense / Math.max(today.getDate(), 1)) * (daysInMonth - today.getDate())
      + upcomingRecurring.reduce((sum, item) => sum + Number(item.amount), 0),
  )
  const recurringTransactions = currentMonthTransactions.filter((transaction) => transaction.type === 'expense' && transaction.recurringId)
  const fixedPaid = recurringTransactions.reduce((sum, transaction) => sum + Number(transaction.amount), 0)
  const fixedRemaining = recurring.filter((item) => item.active
    && !recurringTransactions.some((transaction) => transaction.recurringId === item.id))
    .reduce((sum, item) => sum + Number(item.amount), 0)
  const fixedCommitments = fixedPaid + fixedRemaining
  const flexibleExpense = currentMonthTransactions
    .filter((transaction) => transaction.type === 'expense' && !transaction.recurringId)
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0)
  const plannedIncome = Math.max(Number(monthlyPlan.income) || 0, income)
  const savingsTarget = Number(monthlyPlan.savings) || 0
  const expectedIncomeRemaining = Math.max(plannedIncome - income, 0)
  const planAllowance = plannedIncome - savingsTarget - fixedCommitments - flexibleExpense
  const cashAllowance = totalBalance + expectedIncomeRemaining - savingsTarget - fixedRemaining
  const budgetAllowance = budget - expense
  const safeToSpend = Math.min(planAllowance, cashAllowance, budgetAllowance)
  const daysRemaining = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1
  const dailyAllowance = safeToSpend > 0 ? Math.floor(safeToSpend / Math.max(daysRemaining, 1)) : 0

  function updateMonthlyPlan(field, value) {
    setMonthlyPlans((items) => ({
      ...items,
      [currentMonth]: { ...items[currentMonth], [field]: value },
    }))
  }

  const chartData = useMemo(() => {
    const days = new Map()
    currentMonthTransactions.forEach((transaction) => {
      const day = Number(transaction.date.slice(8, 10))
      const item = days.get(day) || { name: String(day), expense: 0, income: 0 }
      if (transaction.type === 'expense' || transaction.type === 'income') item[transaction.type] += transaction.amount / 10000
      days.set(day, item)
    })
    return [...days.values()].sort((a, b) => Number(a.name) - Number(b.name))
  }, [currentMonthTransactions])

  const categoryTotals = useMemo(() => {
    const result = {}
    currentMonthTransactions.filter((t) => t.type === 'expense').forEach((t) => {
      result[t.category] = (result[t.category] || 0) + t.amount
    })
    return Object.entries(result).sort((a, b) => b[1] - a[1])
  }, [currentMonthTransactions])

  const filteredTransactions = transactions.filter((t) => {
    const matchesSearch = t.title.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = categoryFilter === 'Tất cả' || t.category === categoryFilter
    const matchesDate = (!dateFrom || t.date >= dateFrom) && (!dateTo || t.date <= dateTo)
    return matchesSearch && matchesCategory && matchesDate
  }).sort((a, b) => b.date.localeCompare(a.date))

  function saveTransaction(form) {
    const amount = Number(form.amount)
    const transaction = {
      id: form.id || Date.now(),
      title: form.title,
      category: form.type === 'transfer' ? 'Chuyển tiền' : form.category,
      amount,
      date: form.date,
      type: form.type,
      source: form.source,
      targetSource: form.type === 'transfer' ? form.targetSource : undefined,
      receipt: form.receipt || null,
    }
    setTransactions((items) => form.id
      ? items.map((item) => item.id === form.id ? transaction : item)
      : [transaction, ...items])
    setTransactionToEdit(null)
    setModal(null)
  }

  function openTransaction(type = 'expense', transaction = null) {
    setTransactionType(transaction?.type || type)
    setTransactionToEdit(transaction)
    setModal('transaction')
  }

  function deleteTransaction(id) {
    if (!window.confirm('Xóa giao dịch này? Số dư nguồn tiền sẽ được tính lại.')) return
    setTransactions((items) => items.filter((item) => item.id !== id))
  }

  function addSource(form) {
    setSources((items) => [...items, {
      id: Date.now(),
      name: form.name,
      type: form.type,
      balance: Number(form.balance),
      openingBalance: Number(form.balance),
      openingDate: form.openingDate,
      ledgerVersion: 1,
      color: form.type === 'Ngân hàng' ? '#2563eb' : form.type === 'Ví điện tử' ? '#db2777' : '#2563eb',
    }])
    setModal(null)
  }

  function updateSourceOpeningBalance(sourceId, openingBalance, openingDate) {
    setSources((items) => items.map((source) => source.id === sourceId
      ? { ...source, openingBalance: Number(openingBalance), openingDate }
      : source))
    setSourceToEdit(null)
    setModal(null)
  }

  function clearLocalData() {
    const accepted = window.confirm('Xóa toàn bộ ví, giao dịch, khoản định kỳ, danh mục riêng, mục tiêu tiết kiệm, kế hoạch tháng và ngân sách đã lưu trên trình duyệt này? Tải bản sao lưu trước nếu cần giữ lại dữ liệu.')
    if (!accepted) return
    setSources([])
    setTransactions([])
    setRecurring([])
    setCustomCategories([])
    setGoals([])
    setCategoryBudgets({})
    setMonthlyPlans({})
    setBudget(8000000)
    setSearch('')
    setCategoryFilter('Tất cả')
    setImportMessage('')
    setImportError(false)
    setCsvData(null)
    generatedRef.current.clear()
    localStorage.removeItem('manualSummary')
    setActiveNav('Tổng quan')
  }

  function addRecurring(form) {
    setRecurring((items) => [...items, {
      id: Date.now(),
      name: form.name,
      amount: Number(form.amount),
      day: Number(form.day),
      category: form.category,
      active: true,
      source: form.source,
      generatedMonths: [],
    }])
    setModal(null)
  }

  function addGoal(form) {
    setGoals((items) => [...items, {
      id: Date.now(),
      name: form.name.trim(),
      target: Number(form.target),
      saved: Number(form.saved) || 0,
      dueDate: form.dueDate || '',
    }])
    setModal(null)
  }

  function addGoalContribution(goalId, amount) {
    setGoals((items) => items.map((goal) => goal.id === goalId
      ? { ...goal, saved: Number(goal.saved) + Number(amount) }
      : goal))
    setGoalToUpdate(null)
    setModal(null)
  }

  function deleteGoal(goalId) {
    if (!window.confirm('Xóa mục tiêu tiết kiệm này?')) return
    setGoals((items) => items.filter((goal) => goal.id !== goalId))
  }

  function addCustomCategory(name) {
    const category = name.trim()
    const categoryKey = category.toLocaleLowerCase()
    if (!category || ['Thu nhập', 'Chuyển tiền', ...Object.keys(categoryMeta)].some((item) => item.toLocaleLowerCase() === categoryKey)) {
      throw new Error('Tên danh mục trống hoặc đã được sử dụng.')
    }
    if (customCategories.some((item) => item.toLocaleLowerCase() === categoryKey)) {
      throw new Error('Danh mục này đã tồn tại.')
    }
    setCustomCategories((items) => [...items, category])
    setModal(null)
  }

  function removeCustomCategory(category) {
    if (!window.confirm(`Xóa danh mục "${category}" khỏi danh sách? Các giao dịch cũ vẫn được giữ nguyên.`)) return
    setCustomCategories((items) => items.filter((item) => item !== category))
    setCategoryBudgets((items) => {
      const next = { ...items }
      delete next[category]
      return next
    })
  }

  async function loadCsv(file) {
    if (!file) return
    setImportError(false)
    try {
      const parsed = parseCsvText(await file.text())
      if (parsed.length < 2 || parsed[0].length < 2) throw new Error('CSV cần có hàng tiêu đề và ít nhất một hàng giao dịch.')
      setCsvData(parsed)
      setModal('csv')
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : 'Không thể đọc tệp CSV.')
      setImportError(true)
    }
    if (csvImportRef.current) csvImportRef.current.value = ''
  }

  function importCsvTransactions(newTransactions, duplicates, skipped) {
    const imported = newTransactions.map((transaction, index) => ({
      ...transaction,
      id: `csv-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
    }))
    setTransactions((items) => [...imported, ...items])
    setImportMessage(`Đã nhập ${newTransactions.length} giao dịch; bỏ qua ${duplicates} giao dịch trùng và ${skipped} dòng không hợp lệ.`)
    setImportError(false)
    setCsvData(null)
    setModal(null)
  }

  function exportBackup() {
    downloadFile(`spendly-backup-${todayString}.json`, JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      sources,
      transactions,
      recurring,
      goals,
      customCategories,
      budget,
      categoryBudgets,
      monthlyPlans,
    }, null, 2), 'application/json')
  }

  function exportCsv() {
    const rows = [
      ['Ngày', 'Tên giao dịch', 'Loại', 'Danh mục', 'Nguồn tiền', 'Số tiền'],
      ...filteredTransactions.map((transaction) => [
        transaction.date,
        transaction.title,
        transaction.type === 'income' ? 'Thu nhập' : transaction.type === 'transfer' ? 'Chuyển tiền' : 'Chi tiêu',
        transaction.category,
        transaction.type === 'transfer' ? `${transaction.source} → ${transaction.targetSource}` : transaction.source,
        transaction.amount,
      ]),
    ]
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
    downloadFile(`spendly-giao-dich-${todayString}.csv`, csv, 'text/csv;charset=utf-8')
  }

  async function importBackup(file) {
    if (!file) return
    setImportError(false)
    try {
      const data = JSON.parse(await file.text())
      const valid = Array.isArray(data.sources)
        && Array.isArray(data.transactions)
        && Array.isArray(data.recurring)
        && Number.isFinite(Number(data.budget))
        && data.sources.every((source) => source
          && typeof source.name === 'string'
          && Number.isFinite(Number(source.balance))
          && (source.ledgerVersion !== 1 || (Number.isFinite(Number(source.openingBalance)) && typeof source.openingDate === 'string')))
        && data.transactions.every((transaction) => transaction
          && typeof transaction.title === 'string'
          && typeof transaction.date === 'string'
          && Number.isFinite(Number(transaction.amount))
          && typeof transaction.source === 'string'
          && (transaction.type !== 'transfer' || typeof transaction.targetSource === 'string')
          && ['income', 'expense', 'transfer'].includes(transaction.type))
        && data.recurring.every((item) => item
          && typeof item.name === 'string'
          && Number.isFinite(Number(item.amount))
          && Number.isFinite(Number(item.day)))
      if (!valid) throw new Error('Tệp không đúng định dạng sao lưu Spendly.')
      setSources(data.sources.map((source) => ({
        ...source,
        openingBalance: source.ledgerVersion === 1 ? Number(source.openingBalance) : Number(source.balance) || 0,
        openingDate: source.ledgerVersion === 1 ? source.openingDate : todayString,
        ledgerVersion: 1,
      })))
      setTransactions(data.transactions)
      setRecurring(data.recurring)
      setGoals(Array.isArray(data.goals) ? data.goals : [])
      setCustomCategories(Array.isArray(data.customCategories) ? data.customCategories.filter((item) => typeof item === 'string') : [])
      setBudget(Number(data.budget))
      setCategoryBudgets(data.categoryBudgets && typeof data.categoryBudgets === 'object' ? data.categoryBudgets : {})
      setMonthlyPlans(normalizeMonthlyPlans(data.monthlyPlans))
      setImportMessage('Đã khôi phục dữ liệu từ tệp sao lưu.')
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : 'Không thể đọc tệp sao lưu.')
      setImportError(true)
    }
    if (importRef.current) importRef.current.value = ''
  }

  const navItems = [
    { label: 'Tổng quan', icon: LayoutDashboard },
    { label: 'Giao dịch', icon: ReceiptText },
    { label: 'Nguồn tiền', icon: WalletCards },
    { label: 'Ngân sách', icon: Target },
    { label: 'Định kỳ', icon: Repeat2 },
    { label: 'Kế hoạch tháng', icon: CalendarDays },
    { label: 'Mục tiêu', icon: PiggyBank },
    { label: 'Báo cáo', icon: BarChart3 },
    { label: 'Cài đặt', icon: Settings },
  ]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><CircleDollarSign size={20} /></span>
          <span>Spendly</span>
        </div>
        <nav>
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={activeNav === label ? 'nav-item active' : 'nav-item'} onClick={() => setActiveNav(label)}>
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile">
            <div className="avatar">NT</div>
            <div><strong>Nguyen Tuong</strong><span>Personal account</span></div>
            <ChevronDown size={16} />
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">Chào buổi chiều, Tuong 👋</p>
            <h1>{activeNav}</h1>
          </div>
          <div className="header-actions">
            <button className="icon-button" aria-label="Thông báo"><Bell size={18} /><span className="notify-dot" /></button>
            <button className="primary-button" onClick={() => openTransaction('expense')}><Plus size={17} /> Thêm giao dịch</button>
          </div>
        </header>

        {activeNav === 'Tổng quan' && (
          <Overview
            totalBalance={totalBalance}
            income={income}
            expense={expense}
            budget={budget}
            budgetPercent={budgetPercent}
            projectedExpense={projectedExpense}
            safeToSpend={safeToSpend}
            categoryBudgets={categoryBudgets}
            chartData={chartData}
            categoryTotals={categoryTotals}
            transactions={[...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)}
            setActiveNav={setActiveNav}
            openTransaction={openTransaction}
          />
        )}

        {activeNav === 'Giao dịch' && (
          <TransactionsView
            transactions={filteredTransactions}
            search={search}
            setSearch={setSearch}
            categoryFilter={categoryFilter}
            setCategoryFilter={setCategoryFilter}
            categories={categoryOptions}
            dateFrom={dateFrom}
            setDateFrom={setDateFrom}
            dateTo={dateTo}
            setDateTo={setDateTo}
            openNewTransaction={() => openTransaction('expense')}
            exportCsv={exportCsv}
            exportBackup={exportBackup}
            importRef={importRef}
            importBackup={importBackup}
            importMessage={importMessage}
            importError={importError}
            csvImportRef={csvImportRef}
            loadCsv={loadCsv}
            onEditTransaction={(transaction) => openTransaction(transaction.type, transaction)}
            onDeleteTransaction={deleteTransaction}
          />
        )}

        {activeNav === 'Nguồn tiền' && (
          <SourcesView sources={sourcesWithBalances} setModal={setModal} onEditSource={(source) => { setSourceToEdit(source); setModal('sourceEdit') }} />
        )}

        {activeNav === 'Ngân sách' && (
          <BudgetView budget={budget} setBudget={setBudget} expense={expense} transactions={currentMonthTransactions} categoryBudgets={categoryBudgets} setCategoryBudgets={setCategoryBudgets} categories={categories} />
        )}

        {activeNav === 'Định kỳ' && (
          <RecurringView recurring={recurring} setRecurring={setRecurring} setModal={setModal} />
        )}
        {activeNav === 'Kế hoạch tháng' && <MonthlyPlanView
          month={currentMonth}
          plan={monthlyPlan}
          onChange={updateMonthlyPlan}
          plannedIncome={plannedIncome}
          actualIncome={income}
          savingsTarget={savingsTarget}
          fixedCommitments={fixedCommitments}
          fixedPaid={fixedPaid}
          fixedRemaining={fixedRemaining}
          flexibleExpense={flexibleExpense}
          totalBalance={totalBalance}
          safeToSpend={safeToSpend}
          dailyAllowance={dailyAllowance}
          daysRemaining={daysRemaining}
          budgetAllowance={budgetAllowance}
        />}
        {activeNav === 'Mục tiêu' && <GoalsView goals={goals} setModal={setModal} onContribute={(goal) => { setGoalToUpdate(goal); setModal('goalContribution') }} onDelete={deleteGoal} />}
        {activeNav === 'Báo cáo' && <ReportsView transactions={transactions} />}
        {activeNav === 'Cài đặt' && <SettingsView
          transactions={transactions}
          sources={sources}
          customCategories={customCategories}
          exportBackup={exportBackup}
          importRef={importRef}
          importBackup={importBackup}
          clearLocalData={clearLocalData}
          importMessage={importMessage}
          importError={importError}
          onAddCategory={() => setModal('category')}
          onRemoveCategory={removeCustomCategory}
        />}
      </main>

      {modal === 'transaction' && <TransactionModal
        key={transactionToEdit?.id || transactionType}
        onClose={() => { setModal(null); setTransactionToEdit(null) }}
        onSubmit={saveTransaction}
        sources={sources}
        categories={categories}
        initialType={transactionType}
        transaction={transactionToEdit}
      />}
      {modal === 'source' && <SourceModal onClose={() => setModal(null)} onSubmit={addSource} sources={sources} />}
      {modal === 'recurring' && <RecurringModal onClose={() => setModal(null)} onSubmit={addRecurring} sources={sources} categories={categories} />}
      {modal === 'goal' && <GoalModal onClose={() => setModal(null)} onSubmit={addGoal} />}
      {modal === 'goalContribution' && goalToUpdate && <GoalContributionModal
        goal={goalToUpdate}
        onClose={() => { setModal(null); setGoalToUpdate(null) }}
        onSubmit={(amount) => addGoalContribution(goalToUpdate.id, amount)}
      />}
      {modal === 'category' && <CategoryModal onClose={() => setModal(null)} onSubmit={addCustomCategory} />}
      {modal === 'csv' && csvData && <CSVImportModal
        rows={csvData}
        sources={sources}
        categories={categories}
        existingTransactions={transactions}
        onClose={() => { setModal(null); setCsvData(null) }}
        onImport={importCsvTransactions}
      />}
      {modal === 'sourceEdit' && sourceToEdit && <SourceBalanceModal
        source={sourceToEdit}
        onClose={() => { setModal(null); setSourceToEdit(null) }}
        onSubmit={(amount, date) => updateSourceOpeningBalance(sourceToEdit.id, amount, date)}
      />}
    </div>
  )
}

function toDateInput(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseCsvText(text) {
  const source = text.replace(/^\uFEFF/, '')
  const firstLine = source.split(/\r?\n/, 1)[0] || ''
  let delimiter = ','
  let bestCount = -1
  for (const candidate of [',', ';', '\t']) {
    let count = 0
    let quoted = false
    for (let index = 0; index < firstLine.length; index += 1) {
      if (firstLine[index] === '"') {
        if (quoted && firstLine[index + 1] === '"') index += 1
        else quoted = !quoted
      } else if (!quoted && firstLine[index] === candidate) count += 1
    }
    if (count > bestCount) { delimiter = candidate; bestCount = count }
  }
  if (bestCount < 1) throw new Error('Không nhận diện được cột trong tệp CSV.')

  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (character === '"') {
      if (quoted && source[index + 1] === '"') { cell += '"'; index += 1 }
      else quoted = !quoted
    } else if (!quoted && character === delimiter) {
      row.push(cell.trim()); cell = ''
    } else if (!quoted && (character === '\n' || character === '\r')) {
      if (character === '\r' && source[index + 1] === '\n') index += 1
      row.push(cell.trim()); cell = ''
      if (row.some((value) => value !== '')) rows.push(row)
      row = []
    } else cell += character
  }
  if (quoted) throw new Error('Tệp CSV có dấu ngoặc kép chưa được đóng.')
  row.push(cell.trim())
  if (row.some((value) => value !== '')) rows.push(row)
  const width = Math.max(...rows.map((entry) => entry.length))
  return rows.map((entry) => [...entry, ...Array(Math.max(0, width - entry.length)).fill('')])
}

function parseImportedDate(value) {
  const input = String(value || '').trim()
  let match = input.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
  if (match) return validDateParts(Number(match[1]), Number(match[2]), Number(match[3]))
  match = input.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)
  if (match) return validDateParts(Number(match[3]), Number(match[2]), Number(match[1]))
  return ''
}

function validDateParts(year, month, day) {
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return ''
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseImportedAmount(value) {
  let input = String(value ?? '').trim().replace(/vnd|vnđ|[₫đ\s]/gi, '')
  if (!input) return NaN
  const negativeByParentheses = input.startsWith('(') && input.endsWith(')')
  input = input.replace(/[()]/g, '').replace(/[.,](?=\d{3}(?:\D|$))/g, '').replace(',', '.')
  const amount = Number(input)
  return Number.isFinite(amount) ? (negativeByParentheses ? -Math.abs(amount) : amount) : NaN
}

function csvCell(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`
}

function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Overview({ totalBalance, income, expense, budget, budgetPercent, projectedExpense, safeToSpend, categoryBudgets, chartData, categoryTotals, transactions, setActiveNav, openTransaction }) {
  return (
    <>
      <section className="summary-grid">
        <SummaryCard title="Tổng số dư" amount={totalBalance} tone="dark" note="Nhấn để quản lý ví" onClick={() => setActiveNav('Nguồn tiền')} />
        <SummaryCard title="Tổng thu nhập" amount={income} tone="green" note="Nhấn để ghi thu nhập" onClick={() => openTransaction('income')} />
        <SummaryCard title="Tổng chi tiêu" amount={expense} tone="blue" note="Nhấn để ghi chi tiêu" onClick={() => openTransaction('expense')} />
      </section>

      <section className="dashboard-grid">
        <div className="panel cash-flow">
          <div className="panel-header">
            <div><p className="panel-kicker">Thu chi</p><h2>Dòng tiền</h2></div>
            <span className="chart-period">Tháng này</span>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 5, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="income" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#60a5fa" stopOpacity={0.28}/><stop offset="95%" stopColor="#60a5fa" stopOpacity={0}/></linearGradient>
                  <linearGradient id="expense" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#f59e0b" stopOpacity={0.18}/><stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#1a3048" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#7f96af', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#7f96af', fontSize: 12 }} tickFormatter={(v) => `${v / 100}tr`} />
                <Tooltip formatter={(v) => `${VND.format(v * 10000)} đ`} />
                <Area type="monotone" dataKey="income" stroke="#60a5fa" strokeWidth={2.5} fill="url(#income)" />
                <Area type="monotone" dataKey="expense" stroke="#f59e0b" strokeWidth={2.5} fill="url(#expense)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel budget-card">
          <div className="panel-header"><div><p className="panel-kicker">Ngân sách tháng</p><h2>Hạn mức chi tiêu</h2></div><button className="text-button" onClick={() => setActiveNav('Ngân sách')}>Quản lý</button></div>
          <div className="budget-ring" style={{ '--percent': `${budgetPercent * 3.6}deg` }}>
            <div><strong>{Math.round(budgetPercent)}%</strong><span>đã dùng</span></div>
          </div>
          <div className="budget-legend">
            <div><span className="dot purple" /><p>Đã chi</p><strong>{VND.format(expense)} đ</strong></div>
            <div><span className="dot gray" /><p>Còn lại</p><strong>{VND.format(Math.max(budget - expense, 0))} đ</strong></div>
          </div>
          <div className="forecast-line"><span>Dự kiến chi cuối tháng</span><strong>{VND.format(projectedExpense)} đ</strong></div>
          <div className="forecast-line"><span>Còn có thể chi theo kế hoạch</span><strong className={safeToSpend < 0 ? 'negative' : 'positive'}>{VND.format(safeToSpend)} đ</strong></div>
          {projectedExpense > budget && <p className="forecast-warning">Có thể vượt hạn mức khoảng {VND.format(projectedExpense - budget)} đ.</p>}
          <button className="text-button plan-link" onClick={() => setActiveNav('Kế hoạch tháng')}>Xem kế hoạch tháng</button>
          {Object.entries(categoryBudgets).filter(([, limit]) => Number(limit) > 0).length > 0 && (
            <p className="budget-hint">Ngân sách danh mục đã thiết lập</p>
          )}
        </div>

        <div className="panel category-card">
          <div className="panel-header"><div><p className="panel-kicker">Phân tích</p><h2>Chi tiêu theo danh mục</h2></div></div>
          <div className="category-list">
            {categoryTotals.length ? categoryTotals.slice(0, 5).map(([name, amount]) => {
              const total = categoryTotals.reduce((sum, [, value]) => sum + value, 0)
              const percent = Math.round((amount / total) * 100)
              return (
                <div className="category-row" key={name}>
                  <span className="category-icon" style={{ background: `${getCategoryMeta(name).color}18`, color: getCategoryMeta(name).color }}><CategoryGlyph category={name} /></span>
                  <div className="category-info"><div><strong>{name}</strong><span>{percent}%</span></div><div className="progress"><i style={{ width: `${percent}%`, background: getCategoryMeta(name).color }} /></div></div>
                  <strong className="category-amount">{VND.format(amount)} đ</strong>
                </div>
              )
            }) : <p className="empty-text">Chưa có dữ liệu chi tiêu</p>}
          </div>
        </div>

        <div className="panel recent-card">
          <div className="panel-header"><div><p className="panel-kicker">Mới nhất</p><h2>Giao dịch gần đây</h2></div><button className="text-button" onClick={() => setActiveNav('Giao dịch')}>Xem tất cả</button></div>
          <TransactionList transactions={transactions} compact />
        </div>
      </section>
    </>
  )
}

function SummaryCard({ title, amount, tone, note, onClick }) {
  return (
    <button type="button" className={`summary-card ${tone}`} onClick={onClick}>
      <div className="summary-icon"><Plus size={14} /></div>
      <p>{title}</p>
      <h3>{VND.format(amount)} <small>đ</small></h3>
      <span>{note}</span>
    </button>
  )
}

function TransactionList({ transactions, compact = false, onEdit, onDelete }) {
  const [receipt, setReceipt] = useState(null)
  return (
    <>
      <div className={compact ? 'transaction-list compact' : 'transaction-list'}>
        {transactions.map((t) => (
        <div className="transaction-row" key={t.id}>
          <span className="transaction-icon" style={{ background: `${getCategoryMeta(t.category).color}18`, color: getCategoryMeta(t.category).color }}><CategoryGlyph category={t.category} size={15} /></span>
          <div className="transaction-name"><strong>{t.title}</strong><span>{t.type === 'transfer' ? `${t.source} → ${t.targetSource}` : `${t.category} · ${t.source}`}</span></div>
          <div className="transaction-date">{formatDate(t.date)}</div>
          <strong className={`amount ${t.type === 'income' ? 'income' : t.type === 'transfer' ? 'transfer' : ''}`}>{t.type === 'transfer' ? '↔ ' : t.type === 'income' ? '+' : '-'}{VND.format(t.amount)} đ</strong>
          {!compact && onEdit && <div className="transaction-actions">
            {t.receipt && <button type="button" aria-label={`Xem hóa đơn ${t.title}`} onClick={() => setReceipt(t.receipt)}><Eye size={14} /></button>}
            <button type="button" aria-label={`Sửa ${t.title}`} onClick={() => onEdit(t)}><Pencil size={14} /></button>
            <button type="button" aria-label={`Xóa ${t.title}`} onClick={() => onDelete(t.id)}><Trash2 size={14} /></button>
          </div>}
        </div>
        ))}
        {!transactions.length && <p className="empty-text">Không tìm thấy giao dịch phù hợp.</p>}
      </div>
      {receipt && <ReceiptPreviewModal receipt={receipt} onClose={() => setReceipt(null)} />}
    </>
  )
}

function formatDate(date) {
  const d = new Date(`${date}T00:00:00`)
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

function TransactionsView({ transactions, search, setSearch, categoryFilter, setCategoryFilter, categories, dateFrom, setDateFrom, dateTo, setDateTo, openNewTransaction, exportCsv, exportBackup, importRef, importBackup, importMessage, importError, csvImportRef, loadCsv, onEditTransaction, onDeleteTransaction }) {
  return (
    <section className="panel page-panel">
      <div className="toolbar">
        <div className="search-box"><Search size={17} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm giao dịch..." /></div>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option>Tất cả</option>
          {categories.map((category) => <option key={category}>{category}</option>)}
        </select>
        <button className="secondary-button" onClick={openNewTransaction}><Plus size={16} /> Giao dịch mới</button>
      </div>
      <div className="transaction-tools">
        <label>Từ ngày<input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></label>
        <label>Đến ngày<input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></label>
        <button className="secondary-button" onClick={exportCsv}><Download size={15} /> Xuất CSV</button>
        <button className="secondary-button" onClick={exportBackup}><Download size={15} /> Sao lưu JSON</button>
        <button className="secondary-button" onClick={() => csvImportRef.current?.click()}><FileUp size={15} /> Nhập CSV</button>
        <button className="secondary-button" onClick={() => importRef.current?.click()}><FileUp size={15} /> Khôi phục</button>
        <input ref={importRef} className="hidden-input" type="file" accept="application/json,.json" onChange={(e) => importBackup(e.target.files?.[0])} />
        <input ref={csvImportRef} className="hidden-input" type="file" accept=".csv,text/csv" onChange={(e) => loadCsv(e.target.files?.[0])} />
      </div>
      {importMessage && <p className={`import-message${importError ? ' error' : ''}`} role={importError ? 'alert' : 'status'}>{importMessage}</p>}
      <TransactionList transactions={transactions} onEdit={onEditTransaction} onDelete={onDeleteTransaction} />
    </section>
  )
}

function SourcesView({ sources, setModal, onEditSource }) {
  const total = sources.reduce((sum, s) => sum + s.balance, 0)
  return (
    <>
      <div className="section-heading"><div><p className="panel-kicker">Ví & tài khoản</p><h2>Tổng tài sản: {VND.format(total)} đ</h2></div><button className="primary-button" onClick={() => setModal('source')}><Plus size={17} /> Thêm nguồn tiền</button></div>
      <section className="source-grid">
        {sources.map((source) => (
          <div className="source-card" key={source.id}>
            <div className="source-top"><span className="source-icon" style={{ background: source.type === 'Ví điện tử' ? '#db2777' : '#2563eb' }}>{source.type === 'Ngân hàng' ? <CreditCard size={20} /> : <WalletCards size={20} />}</span><button className="source-edit" onClick={() => onEditSource(source)}><Pencil size={13} /> Sửa số dư đầu kỳ</button></div>
            <p>{source.type}</p><h3>{source.name}</h3>
            <strong>{VND.format(source.balance)} đ</strong>
            <div className="source-footer"><span>Đầu kỳ {VND.format(source.openingBalance)} đ · từ {formatDate(source.openingDate)}</span><span className="status">Hoạt động</span></div>
          </div>
        ))}
        {!sources.length && <div className="empty-sources"><WalletCards size={26} /><strong>Chưa có nguồn tiền</strong><span>Thêm ví tiền mặt, ngân hàng hoặc ví điện tử và nhập số dư hiện tại của bạn.</span><button className="primary-button" onClick={() => setModal('source')}><Plus size={16} /> Thêm nguồn tiền</button></div>}
      </section>
    </>
  )
}

function BudgetView({ budget, setBudget, expense, transactions, categoryBudgets, setCategoryBudgets, categories }) {
  const percent = budget ? Math.min((expense / budget) * 100, 100) : 0
  const expensesByCategory = transactions.reduce((totals, transaction) => {
    if (transaction.type === 'expense') totals[transaction.category] = (totals[transaction.category] || 0) + transaction.amount
    return totals
  }, {})
  return (
    <>
      <section className="budget-layout">
        <div className="panel budget-settings">
        <p className="panel-kicker">Thiết lập tháng này</p><h2>Hạn mức chi tiêu</h2>
        <label>Số tiền giới hạn</label>
        <div className="money-input"><input type="number" value={budget} onChange={(e) => setBudget(Number(e.target.value))} /><span>đ</span></div>
        <div className="budget-progress"><div><span>Tiến độ sử dụng</span><strong>{Math.round(percent)}%</strong></div><div className="progress large"><i style={{ width: `${percent}%` }} /></div></div>
        <div className="budget-numbers"><div><span>Đã chi</span><strong>{VND.format(expense)} đ</strong></div><div><span>Còn lại</span><strong>{VND.format(Math.max(budget - expense, 0))} đ</strong></div></div>
        </div>
        <div className="panel alert-card">
        <span className="alert-icon">🔔</span><p className="panel-kicker">Cảnh báo tự động</p><h2>{percent >= 80 ? 'Sắp chạm hạn mức!' : 'Bạn đang an toàn'}</h2>
        <p>{percent >= 80 ? `Bạn đã sử dụng ${Math.round(percent)}% ngân sách tháng này. Hãy kiểm soát chi tiêu để không vượt mức.` : 'Chi tiêu hiện tại vẫn nằm trong kế hoạch ngân sách đã đặt.'}</p>
        </div>
      </section>
      <section className="panel category-budget-panel">
        <div className="panel-header"><div><p className="panel-kicker">Kiểm soát chi tiết</p><h2>Ngân sách theo danh mục</h2></div></div>
        <div className="category-budget-list">
          {categories.filter((category) => category !== 'Thu nhập' && category !== 'Chuyển tiền').map((category) => {
            const limit = Number(categoryBudgets[category]) || 0
            const spent = expensesByCategory[category] || 0
            const categoryPercent = limit ? Math.min((spent / limit) * 100, 100) : 0
            return (
              <div className="category-budget-row" key={category}>
                <span className="category-icon" style={{ background: `${getCategoryMeta(category).color}18`, color: getCategoryMeta(category).color }}><CategoryGlyph category={category} /></span>
                <div className="category-budget-info">
                  <strong>{category}</strong>
                  <span>{VND.format(spent)} đ đã chi{limit ? ` / ${VND.format(limit)} đ` : ''}</span>
                  {limit > 0 && <div className="progress"><i style={{ width: `${categoryPercent}%`, background: categoryPercent >= 80 ? '#ef7d38' : getCategoryMeta(category).color }} /></div>}
                </div>
                <label className="category-limit"><span>Hạn mức / tháng</span><input type="number" min="0" value={categoryBudgets[category] || ''} placeholder="Chưa đặt" onChange={(e) => setCategoryBudgets((items) => ({ ...items, [category]: e.target.value === '' ? 0 : Number(e.target.value) }))} /></label>
                {limit > 0 && categoryPercent >= 80 && <strong className="category-warning">Sắp vượt mức</strong>}
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}

function MonthlyPlanView({
  month,
  plan,
  onChange,
  plannedIncome,
  actualIncome,
  savingsTarget,
  fixedCommitments,
  fixedPaid,
  fixedRemaining,
  flexibleExpense,
  totalBalance,
  safeToSpend,
  dailyAllowance,
  daysRemaining,
  budgetAllowance,
}) {
  const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })
  return (
    <div className="monthly-plan-page">
      <section className="panel plan-heading">
        <div><p className="panel-kicker">Kế hoạch tài chính</p><h2>{monthLabel}</h2><p>Xem khoản cần giữ lại trước khi quyết định chi tiêu.</p></div>
        <CalendarDays size={28} />
      </section>
      <section className="plan-highlights">
        <div className="panel plan-highlight primary-plan">
          <span>Còn có thể chi an toàn</span>
          <strong className={safeToSpend < 0 ? 'negative' : ''}>{VND.format(safeToSpend)} đ</strong>
          <small>Sau tiết kiệm, khoản định kỳ, chi đã phát sinh và hạn mức tháng.</small>
        </div>
        <div className="panel plan-highlight">
          <span>Mức chi gợi ý mỗi ngày</span>
          <strong>{VND.format(dailyAllowance)} đ</strong>
          <small>Chia đều trong {daysRemaining} ngày còn lại, tính cả hôm nay.</small>
        </div>
      </section>
      {safeToSpend < 0 ? (
        <div className="plan-alert negative-alert" role="status">Kế hoạch hiện thiếu {VND.format(Math.abs(safeToSpend))} đ. Hãy xem lại thu nhập dự kiến, mục tiêu tiết kiệm hoặc hạn mức chi.</div>
      ) : safeToSpend === 0 ? (
        <div className="plan-alert">Bạn đã dùng hết khoản chi linh hoạt được phép theo kế hoạch tháng này.</div>
      ) : null}
      <section className="plan-details">
        <div className="panel plan-settings">
          <p className="panel-kicker">Thiết lập kế hoạch</p><h2>Thu nhập và tiết kiệm</h2>
          <label>Thu nhập dự kiến trong tháng<div className="money-input"><input type="number" min="0" value={plan.income || ''} onChange={(event) => onChange('income', event.target.value)} placeholder="Nhập số tiền dự kiến" /><span>đ</span></div></label>
          <label>Mục tiêu để dành tháng này<div className="money-input"><input type="number" min="0" value={plan.savings || ''} onChange={(event) => onChange('savings', event.target.value)} placeholder="0" /><span>đ</span></div></label>
          <p className="form-hint">Nếu chưa nhập thu nhập dự kiến, app tạm dùng tổng thu nhập đã ghi nhận trong tháng. Thay đổi kế hoạch không tự tạo giao dịch hay trừ tiền.</p>
        </div>
        <div className="panel plan-breakdown">
          <p className="panel-kicker">Các khoản cần tính</p><h2>Dòng tiền tháng này</h2>
          <div className="plan-breakdown-row"><span>Thu nhập dự kiến</span><strong>{VND.format(plannedIncome)} đ</strong></div>
          <div className="plan-breakdown-row"><span>Đã nhận trong tháng</span><strong className="positive">{VND.format(actualIncome)} đ</strong></div>
          <div className="plan-breakdown-row"><span>Để dành theo mục tiêu</span><strong>−{VND.format(savingsTarget)} đ</strong></div>
          <div className="plan-breakdown-row"><span>Khoản định kỳ tháng này</span><strong>−{VND.format(fixedCommitments)} đ</strong></div>
          <div className="plan-breakdown-sub"><span>Đã ghi nhận {VND.format(fixedPaid)} đ · còn dự kiến {VND.format(fixedRemaining)} đ</span></div>
          <div className="plan-breakdown-row"><span>Chi linh hoạt đã phát sinh</span><strong>−{VND.format(flexibleExpense)} đ</strong></div>
          <div className="plan-breakdown-row"><span>Số dư hiện có</span><strong>{VND.format(totalBalance)} đ</strong></div>
          <div className="plan-breakdown-row"><span>Ngân sách tổng còn lại</span><strong>{VND.format(budgetAllowance)} đ</strong></div>
        </div>
      </section>
      <p className="plan-disclaimer">Đây là ước tính để hỗ trợ lập kế hoạch, dựa trên số liệu bạn nhập thủ công. Hãy cập nhật giao dịch và khoản định kỳ để con số sát thực tế.</p>
    </div>
  )
}

function RecurringView({ recurring, setRecurring, setModal }) {
  function toggle(id) {
    setRecurring((items) => items.map((item) => item.id === id ? { ...item, active: !item.active } : item))
  }
  const reminders = recurring.filter((item) => item.active && daysUntilDue(item.day) <= 3)
  return (
    <section className="panel page-panel">
      <div className="section-heading compact-heading"><div><p className="panel-kicker">Khoản thanh toán tự động</p><h2>Giao dịch định kỳ</h2></div><button className="primary-button" onClick={() => setModal('recurring')}><Plus size={17} /> Thêm định kỳ</button></div>
      <div className="recurring-list">
        {recurring.map((item) => (
          <div className="recurring-row" key={item.id}>
            <span className="recurring-icon" style={{ background: `${getCategoryMeta(item.category).color}18` }}><Repeat2 size={18} /></span>
            <div><strong>{item.name}</strong><span>{item.category} · Ngày {item.day} hằng tháng</span></div>
            <strong className="recurring-amount">{VND.format(item.amount)} đ</strong>
            <button className={item.active ? 'switch active' : 'switch'} onClick={() => toggle(item.id)}><i /></button>
          </div>
        ))}
      </div>
      {reminders.length > 0 && <div className="recurring-reminder"><Bell size={16} /><span>Sắp đến hạn: {reminders.map((item) => item.name).join(', ')}.</span></div>}
      <p className="recurring-note">Các khoản đang bật sẽ tự ghi nhận vào ngày đến hạn khi bạn mở ứng dụng; nhắc nhở hiển thị trong ứng dụng trước tối đa 3 ngày.</p>
    </section>
  )
}

function daysUntilDue(day) {
  const now = new Date()
  const due = new Date(now.getFullYear(), now.getMonth(), day)
  if (due < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    due.setMonth(due.getMonth() + 1)
  }
  return Math.ceil((due - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000)
}

function ReportsView({ transactions }) {
  const [month, setMonth] = useState(todayString.slice(0, 7))
  const current = transactions.filter((transaction) => transaction.date?.slice(0, 7) === month)
  const previousDate = new Date(`${month}-01T00:00:00`)
  previousDate.setMonth(previousDate.getMonth() - 1)
  const previousMonth = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, '0')}`
  const previous = transactions.filter((transaction) => transaction.date?.slice(0, 7) === previousMonth)
  const totalOf = (items, type) => items.filter((item) => item.type === type).reduce((sum, item) => sum + item.amount, 0)
  const income = totalOf(current, 'income')
  const expense = totalOf(current, 'expense')
  const previousExpense = totalOf(previous, 'expense')
  const categoryTotals = current.filter((item) => item.type === 'expense').reduce((result, item) => {
    result[item.category] = (result[item.category] || 0) + item.amount
    return result
  }, {})
  const categories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])
  const maxCategory = Math.max(...categories.map(([, amount]) => amount), 1)
  const change = previousExpense ? ((expense - previousExpense) / previousExpense) * 100 : null
  return (
    <div className="reports-page">
      <section className="panel report-head">
        <div><p className="panel-kicker">Tổng kết tài chính</p><h2>Báo cáo thu chi</h2></div>
        <label>Tháng xem báo cáo<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
      </section>
      <section className="report-stats">
        <div className="panel report-stat"><span>Thu nhập</span><strong className="positive">{VND.format(income)} đ</strong></div>
        <div className="panel report-stat"><span>Chi tiêu</span><strong>{VND.format(expense)} đ</strong>{change !== null && <small className={change > 0 ? 'negative' : 'positive'}>{change > 0 ? '+' : ''}{change.toFixed(1)}% so với tháng trước</small>}</div>
        <div className="panel report-stat"><span>Dòng tiền ròng</span><strong className={income - expense >= 0 ? 'positive' : 'negative'}>{VND.format(income - expense)} đ</strong></div>
      </section>
      <section className="panel report-categories">
        <div className="panel-header"><div><p className="panel-kicker">Phân bổ chi tiêu</p><h2>Chi theo danh mục</h2></div><span className="report-count">{current.length} giao dịch</span></div>
        {categories.length ? categories.map(([category, amount]) => (
          <div className="report-category" key={category}>
            <span className="category-icon" style={{ background: `${getCategoryMeta(category).color}18`, color: getCategoryMeta(category).color }}><CategoryGlyph category={category} /></span>
            <strong>{category}</strong><div className="progress"><i style={{ width: `${(amount / maxCategory) * 100}%`, background: getCategoryMeta(category).color }} /></div>
            <span>{expense ? Math.round((amount / expense) * 100) : 0}%</span><b>{VND.format(amount)} đ</b>
          </div>
        )) : <p className="empty-text">Chưa có giao dịch trong tháng này.</p>}
      </section>
    </div>
  )
}

function GoalsView({ goals, setModal, onContribute, onDelete }) {
  return (
    <section className="panel page-panel">
      <div className="section-heading compact-heading">
        <div><p className="panel-kicker">Kế hoạch cá nhân</p><h2>Mục tiêu tiết kiệm</h2></div>
        <button className="primary-button" onClick={() => setModal('goal')}><Plus size={16} /> Tạo mục tiêu</button>
      </div>
      {goals.length ? <div className="goal-list">{goals.map((goal) => {
        const progress = goal.target > 0 ? Math.min((Number(goal.saved) / Number(goal.target)) * 100, 100) : 0
        return <article className="goal-card" key={goal.id}>
          <div className="goal-card-header"><div><span className="goal-icon"><PiggyBank size={18} /></span><div><h3>{goal.name}</h3><span>{goal.dueDate ? `Mục tiêu đến ${formatDate(goal.dueDate)}` : 'Không đặt ngày hoàn thành'}</span></div></div><button className="danger-button" onClick={() => onDelete(goal.id)}><Trash2 size={13} /> Xóa</button></div>
          <div className="goal-values"><strong>{VND.format(Number(goal.saved) || 0)} đ</strong><span>trên {VND.format(Number(goal.target) || 0)} đ</span><b>{Math.round(progress)}%</b></div>
          <div className="progress goal-progress"><i style={{ width: `${progress}%` }} /></div>
          <button className="secondary-button" onClick={() => onContribute(goal)}><Plus size={14} /> Ghi nhận khoản tiết kiệm</button>
        </article>
      })}</div> : <p className="empty-text">Chưa có mục tiêu tiết kiệm. Tạo mục tiêu đầu tiên để theo dõi tiến độ.</p>}
      <p className="goal-note">Khoản tiết kiệm ở đây chỉ dùng để theo dõi mục tiêu, không tự tạo giao dịch hoặc thay đổi số dư ví.</p>
    </section>
  )
}

function GoalModal({ onClose, onSubmit }) {
  const [form, setForm] = useState({ name: '', target: '', saved: '0', dueDate: '' })
  return <Modal title="Tạo mục tiêu tiết kiệm" onClose={onClose}><form onSubmit={(event) => {
    event.preventDefault()
    if (form.name.trim() && Number(form.target) > 0 && Number(form.saved) >= 0) onSubmit(form)
  }}>
    <label>Tên mục tiêu<input required maxLength={70} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ví dụ: Quỹ dự phòng" /></label>
    <div className="form-grid"><label>Số tiền mục tiêu<div className="money-input"><input required type="number" min="1" value={form.target} onChange={(event) => setForm({ ...form, target: event.target.value })} /><span>đ</span></div></label><label>Đã tiết kiệm<div className="money-input"><input type="number" min="0" value={form.saved} onChange={(event) => setForm({ ...form, saved: event.target.value })} /><span>đ</span></div></label></div>
    <label>Ngày dự kiến hoàn thành<input type="date" min={todayString} value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></label>
    <p className="form-hint">Đây là bộ theo dõi mục tiêu, không tự trừ tiền từ nguồn tiền.</p>
    <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="submit" className="primary-button">Tạo mục tiêu</button></div>
  </form></Modal>
}

function GoalContributionModal({ goal, onClose, onSubmit }) {
  const [amount, setAmount] = useState('')
  return <Modal title={`Ghi nhận tiết kiệm · ${goal.name}`} onClose={onClose}><form onSubmit={(event) => {
    event.preventDefault()
    if (Number(amount) > 0) onSubmit(Number(amount))
  }}>
    <label>Số tiền ghi nhận<div className="money-input"><input required type="number" min="1" value={amount} onChange={(event) => setAmount(event.target.value)} /><span>đ</span></div></label>
    <p className="form-hint">Chỉ cập nhật tiến độ mục tiêu; không tạo giao dịch thu/chi.</p>
    <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="submit" className="primary-button">Ghi nhận</button></div>
  </form></Modal>
}

function CategoryModal({ onClose, onSubmit }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  return <Modal title="Thêm danh mục" onClose={onClose}><form onSubmit={(event) => {
    event.preventDefault()
    try { onSubmit(name) } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Không thể thêm danh mục.')
    }
  }}>
    <label>Tên danh mục<input required maxLength={40} value={name} onChange={(event) => { setName(event.target.value); setError('') }} placeholder="Ví dụ: Thú cưng" /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="submit" className="primary-button">Lưu danh mục</button></div>
  </form></Modal>
}

function CSVImportModal({ rows, sources, categories, existingTransactions, onClose, onImport }) {
  const headers = rows[0]
  const dataRows = rows.slice(1)
  const findHeader = (keywords) => {
    const index = headers.findIndex((header) => keywords.some((keyword) => header.toLocaleLowerCase().includes(keyword)))
    return index >= 0 ? String(index) : ''
  }
  const [mapping, setMapping] = useState(() => ({
    date: findHeader(['ngày', 'date']),
    title: findHeader(['nội dung', 'mô tả', 'description', 'title', 'diễn giải']),
    amount: findHeader(['số tiền', 'amount', 'thành tiền']),
    debit: findHeader(['ghi nợ', 'debit', 'withdraw']),
    credit: findHeader(['ghi có', 'credit', 'deposit']),
    category: findHeader(['danh mục', 'category']),
    source: findHeader(['nguồn tiền', 'tài khoản', 'source', 'account']),
  }))
  const [defaultSource, setDefaultSource] = useState(sources[0]?.name || '')
  const [defaultCategory, setDefaultCategory] = useState('Khác')
  const [error, setError] = useState('')
  function setField(key, value) { setMapping((old) => ({ ...old, [key]: value })); setError('') }
  function selectField(label, field, optional = false) {
    return <label>{label}<select value={mapping[field]} onChange={(event) => setField(field, event.target.value)}>
      {optional && <option value="">Không dùng</option>}
      {headers.map((header, index) => <option value={String(index)} key={`${index}-${header}`}>{header || `Cột ${index + 1}`}</option>)}
    </select></label>
  }
  const canUseDebitCredit = mapping.debit !== '' || mapping.credit !== ''
  function makeTransactions() {
    const dateIndex = Number(mapping.date)
    const titleIndex = mapping.title === '' ? -1 : Number(mapping.title)
    const amountIndex = mapping.amount === '' ? -1 : Number(mapping.amount)
    const debitIndex = mapping.debit === '' ? -1 : Number(mapping.debit)
    const creditIndex = mapping.credit === '' ? -1 : Number(mapping.credit)
    const categoryIndex = mapping.category === '' ? -1 : Number(mapping.category)
    const sourceIndex = mapping.source === '' ? -1 : Number(mapping.source)
    let skipped = 0
    const candidates = dataRows.map((row) => {
      const date = parseImportedDate(row[dateIndex])
      const title = titleIndex >= 0 ? row[titleIndex].trim() : ''
      let rawAmount = amountIndex >= 0 ? parseImportedAmount(row[amountIndex]) : NaN
      let type = rawAmount < 0 ? 'expense' : 'income'
      if (canUseDebitCredit) {
        const debit = debitIndex >= 0 ? parseImportedAmount(row[debitIndex]) : 0
        const credit = creditIndex >= 0 ? parseImportedAmount(row[creditIndex]) : 0
        if ((!Number.isFinite(debit) || debit === 0) && (!Number.isFinite(credit) || credit === 0)) return null
        if (Number.isFinite(debit) && debit !== 0 && Number.isFinite(credit) && credit !== 0) return null
        if (Number.isFinite(debit) && debit !== 0) { rawAmount = Math.abs(debit); type = 'expense' }
        else { rawAmount = Math.abs(credit); type = 'income' }
      }
      if (!date || date > todayString || !Number.isFinite(rawAmount) || rawAmount === 0) return null
      const amount = Math.abs(rawAmount)
      const sourceName = sourceIndex >= 0 ? row[sourceIndex].trim() : ''
      const source = sources.some((item) => item.name === sourceName) ? sourceName : defaultSource
      if (!source) return null
      const categoryName = categoryIndex >= 0 ? row[categoryIndex].trim() : ''
      const category = type === 'income' ? 'Thu nhập' : categories.includes(categoryName) ? categoryName : defaultCategory
      return { title: title || category, category, amount, date, type, source }
    }).map((candidate) => {
      if (!candidate) skipped += 1
      return candidate
    }).filter(Boolean)
    const existingKeys = new Set(existingTransactions.map((transaction) => [transaction.date, transaction.title, transaction.type, Number(transaction.amount), transaction.source].join('|')))
    const candidateKeys = new Set()
    let duplicates = 0
    const unique = candidates.filter((transaction) => {
      const key = [transaction.date, transaction.title, transaction.type, transaction.amount, transaction.source].join('|')
      if (existingKeys.has(key) || candidateKeys.has(key)) { duplicates += 1; return false }
      candidateKeys.add(key)
      return true
    })
    return { unique, duplicates, skipped }
  }
  const preview = makeTransactions()
  function submit() {
    if (mapping.date === '' || (mapping.amount === '' && !canUseDebitCredit) || !defaultSource || !sources.length) {
      setError('Chọn cột ngày và số tiền (hoặc cột ghi nợ/ghi có), đồng thời cần ít nhất một nguồn tiền.')
      return
    }
    onImport(preview.unique, preview.duplicates, preview.skipped)
  }
  return <Modal title="Nhập giao dịch từ CSV" onClose={onClose}>
    <div className="csv-mapping">
      <p className="form-hint">Chọn cột tương ứng. Ngày hỗ trợ YYYY-MM-DD hoặc DD/MM/YYYY; giao dịch trùng sẽ được bỏ qua.</p>
      <div className="form-grid">{selectField('Cột ngày *', 'date')}{selectField('Nội dung', 'title', true)}</div>
      <div className="form-grid">{selectField('Số tiền', 'amount', true)}{selectField('Ghi nợ / Chi', 'debit', true)}</div>
      <div className="form-grid">{selectField('Ghi có / Thu', 'credit', true)}{selectField('Danh mục', 'category', true)}</div>
      <div className="form-grid">{selectField('Nguồn tiền trong tệp', 'source', true)}<label>Nguồn mặc định<select value={defaultSource} onChange={(event) => setDefaultSource(event.target.value)}>{sources.map((source) => <option key={source.id} value={source.name}>{source.name}</option>)}</select></label></div>
      <label>Danh mục mặc định<select value={defaultCategory} onChange={(event) => setDefaultCategory(event.target.value)}>{categories.filter((category) => category !== 'Thu nhập' && category !== 'Chuyển tiền').map((category) => <option key={category}>{category}</option>)}</select></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!sources.length && <p className="form-error" role="alert">Hãy tạo nguồn tiền trước khi nhập giao dịch.</p>}
      <div className="csv-preview"><strong>Xem trước {Math.min(preview.unique.length, 5)} / {preview.unique.length} giao dịch hợp lệ</strong>
        {preview.unique.slice(0, 5).map((transaction, index) => <div key={`${transaction.date}-${index}`}><span>{transaction.date} · {transaction.title}</span><b>{transaction.type === 'expense' ? '−' : '+'}{VND.format(transaction.amount)} đ</b></div>)}
        <small>Bỏ qua {preview.duplicates} dòng trùng · {preview.skipped} dòng không hợp lệ</small>
      </div>
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="button" className="primary-button" disabled={!preview.unique.length || !sources.length} onClick={submit}>Nhập {preview.unique.length} giao dịch</button></div>
    </div>
  </Modal>
}

function ReceiptPreviewModal({ receipt, onClose }) {
  return <Modal title="Hóa đơn đính kèm" onClose={onClose}><div className="receipt-preview"><img src={receipt} alt="Ảnh hóa đơn đính kèm" /></div></Modal>
}

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal"><div className="modal-header"><h2>{title}</h2><button onClick={onClose}><X size={18} /></button></div>{children}</div>
    </div>
  )
}

function TransactionModal({ onClose, onSubmit, sources, categories, initialType, transaction }) {
  const fileRef = useRef(null)
  const [form, setForm] = useState(() => transaction || {
    title: initialType === 'transfer' ? 'Chuyển tiền' : '',
    amount: '',
    category: initialType === 'income' ? 'Thu nhập' : 'Ăn uống',
    date: todayString,
    type: initialType,
    source: sources[0]?.name || '',
    targetSource: sources[1]?.name || '',
  })
  const [error, setError] = useState('')
  function set(key, value) { setForm((old) => ({ ...old, [key]: value })) }
  function changeType(type) {
    setForm((old) => ({
      ...old,
      type,
      title: type === 'transfer' && !old.title ? 'Chuyển tiền' : old.title,
      category: type === 'income' ? 'Thu nhập' : 'Ăn uống',
      targetSource: old.targetSource || sources.find((source) => source.name !== old.source)?.name || '',
    }))
    setError('')
  }
  function submit(e) {
    e.preventDefault()
    if (!form.title.trim() || Number(form.amount) <= 0) return
    if (!sources.length) {
      setError('Hãy thêm nguồn tiền trước khi ghi giao dịch.')
      return
    }
    if (form.type === 'transfer' && sources.length < 2) {
      setError('Cần ít nhất hai nguồn tiền để chuyển khoản nội bộ.')
      return
    }
    if (form.type === 'transfer' && form.source === form.targetSource) {
      setError('Nguồn chuyển và nguồn nhận phải khác nhau.')
      return
    }
    onSubmit({ ...form, title: form.title.trim(), receipt: form.receipt || transaction?.receipt })
  }
  function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => set('receipt', reader.result)
    reader.readAsDataURL(file)
  }
  return (
    <Modal title={transaction ? 'Sửa giao dịch' : 'Thêm giao dịch'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="type-toggle">
          <button type="button" className={form.type === 'expense' ? 'selected' : ''} onClick={() => changeType('expense')}>Chi tiêu</button>
          <button type="button" className={form.type === 'income' ? 'selected income' : ''} onClick={() => changeType('income')}>Thu nhập</button>
          <button type="button" className={form.type === 'transfer' ? 'selected transfer' : ''} onClick={() => changeType('transfer')}>Chuyển tiền</button>
        </div>
        <label>{form.type === 'transfer' ? 'Nội dung chuyển tiền' : 'Tên giao dịch'}<input required value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Ví dụ: Siêu thị..." /></label>
        <div className="form-grid"><label>Số tiền<div className="money-input"><input required min="1" type="number" value={form.amount} onChange={(e) => set('amount', e.target.value)} /><span>đ</span></div></label><label>Ngày<input required max={todayString} type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></label></div>
        {form.type === 'transfer' ? (
          <div className="form-grid">
            <label>Từ nguồn<select required value={form.source} onChange={(e) => set('source', e.target.value)}>{sources.map((s) => <option key={s.id}>{s.name}</option>)}</select></label>
            <label>Đến nguồn<select required value={form.targetSource} onChange={(e) => set('targetSource', e.target.value)}>{sources.map((s) => <option key={s.id}>{s.name}</option>)}</select></label>
          </div>
        ) : (
          <div className="form-grid">
            <label>Danh mục<select value={form.category} onChange={(e) => set('category', e.target.value)}>{(form.type === 'income' ? ['Thu nhập', 'Khác', ...categories.filter((c) => !['Thu nhập', 'Chuyển tiền', 'Khác'].includes(c))] : categories.filter((c) => c !== 'Thu nhập' && c !== 'Chuyển tiền')).map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Nguồn tiền<select required value={form.source} onChange={(e) => set('source', e.target.value)}>{sources.map((s) => <option key={s.id}>{s.name}</option>)}</select></label>
          </div>
        )}
        <button type="button" className="upload-box" onClick={() => fileRef.current?.click()}><Upload size={18} /><span>{form.receipt ? 'Đã đính kèm hóa đơn' : 'Chụp ảnh hoặc tải hóa đơn lên'}</span></button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={handleFile} />
        {error && <p className="form-error" role="alert">{error}</p>}
        {!sources.length && <p className="form-hint">Chưa có ví. Thêm nguồn tiền ở mục “Nguồn tiền” trước nhé.</p>}
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="submit" className="primary-button">{transaction ? 'Cập nhật' : 'Lưu giao dịch'}</button></div>
      </form>
    </Modal>
  )
}

function SourceModal({ onClose, onSubmit, sources }) {
  const [form, setForm] = useState({ name: '', type: 'Tiền mặt', balance: '', openingDate: todayString })
  const [error, setError] = useState('')
  function set(key, value) { setForm((old) => ({ ...old, [key]: value })) }
  return <Modal title="Thêm nguồn tiền" onClose={onClose}><form onSubmit={(e) => {
    e.preventDefault()
    const name = form.name.trim()
    if (sources.some((source) => source.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setError('Tên nguồn tiền này đã tồn tại.')
      return
    }
    if (name) onSubmit({ ...form, name })
  }}><label>Tên nguồn tiền<input required value={form.name} onChange={(e) => { set('name', e.target.value); setError('') }} placeholder="Ví dụ: Ví tiền mặt" /></label><label>Loại nguồn<select value={form.type} onChange={(e) => set('type', e.target.value)}><option>Tiền mặt</option><option>Ngân hàng</option><option>Ví điện tử</option></select></label><label>Số dư đầu kỳ<div className="money-input"><input required min="0" type="number" value={form.balance} onChange={(e) => set('balance', e.target.value)} /><span>đ</span></div></label><label>Bắt đầu theo dõi từ<input required max={todayString} type="date" value={form.openingDate} onChange={(e) => set('openingDate', e.target.value)} /></label><p className="form-hint">Nhập số dư tại ngày bắt đầu. Chỉ các giao dịch từ ngày này trở đi mới được tính vào số dư hiện tại.</p>{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="submit" className="primary-button">Thêm nguồn tiền</button></div></form></Modal>
}

function SourceBalanceModal({ source, onClose, onSubmit }) {
  const [balance, setBalance] = useState(String(source.openingBalance ?? 0))
  const [openingDate, setOpeningDate] = useState(source.openingDate || todayString)
  return <Modal title={`Sửa số dư đầu kỳ · ${source.name}`} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSubmit(balance, openingDate) }}><label>Số dư đầu kỳ<div className="money-input"><input required min="0" type="number" value={balance} onChange={(e) => setBalance(e.target.value)} /><span>đ</span></div></label><label>Bắt đầu theo dõi từ<input required max={todayString} type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} /></label><p className="form-hint">Chỉ giao dịch từ ngày này trở đi được cộng/trừ để tính số dư hiện tại.</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="submit" className="primary-button">Lưu số dư</button></div></form></Modal>
}

function SettingsView({ transactions, sources, customCategories, exportBackup, importRef, importBackup, clearLocalData, importMessage, importError, onAddCategory, onRemoveCategory }) {
  return (
    <div className="settings-page">
      <section className="panel settings-card">
        <p className="panel-kicker">Dữ liệu cá nhân</p><h2>Sao lưu và khôi phục</h2>
        <p>Dữ liệu chỉ lưu trên trình duyệt này, không kết nối ngân hàng. Nếu bạn còn thấy số liệu mẫu từ phiên bản demo, hãy dùng mục xóa bên dưới rồi nhập số dư thật để bắt đầu sổ mới.</p>
        <div className="settings-counts"><span>{sources.length} nguồn tiền</span><span>{transactions.length} giao dịch</span></div>
        <div className="settings-actions">
          <button className="secondary-button" onClick={exportBackup}><Download size={15} /> Tải bản sao lưu</button>
          <button className="secondary-button" onClick={() => importRef.current?.click()}><FileUp size={15} /> Khôi phục từ JSON</button>
          <input ref={importRef} className="hidden-input" type="file" accept="application/json,.json" onChange={(e) => importBackup(e.target.files?.[0])} />
        </div>
        {importMessage && <p className={`import-message${importError ? ' error' : ''}`} role={importError ? 'alert' : 'status'}>{importMessage}</p>}
      </section>
      <section className="panel settings-card">
        <p className="panel-kicker">Tùy chỉnh sổ</p><h2>Danh mục giao dịch</h2>
        <p>Thêm danh mục phù hợp với cách bạn theo dõi chi tiêu. Danh mục đã dùng vẫn được giữ trên các giao dịch cũ khi xóa khỏi danh sách.</p>
        <div className="settings-actions"><button className="secondary-button" onClick={onAddCategory}><Plus size={15} /> Thêm danh mục</button></div>
        <div className="custom-category-list">{customCategories.map((category) => <div className="custom-category-row" key={category}><span>{category}</span><button type="button" className="danger-button" onClick={() => onRemoveCategory(category)}><Trash2 size={13} /> Xóa</button></div>)}</div>
      </section>
      <section className="panel settings-card danger-zone">
        <p className="panel-kicker">Bắt đầu lại</p><h2>Xóa dữ liệu trên thiết bị này</h2>
        <p>Xóa toàn bộ ví, giao dịch, khoản định kỳ, danh mục riêng, mục tiêu tiết kiệm, kế hoạch tháng và ngân sách đã lưu trong trình duyệt. Tải bản sao lưu trước nếu bạn muốn giữ dữ liệu.</p>
        <button className="danger-button" onClick={clearLocalData}><Trash2 size={15} /> Xóa toàn bộ dữ liệu</button>
      </section>
    </div>
  )
}

function RecurringModal({ onClose, onSubmit, sources, categories }) {
  const [form, setForm] = useState({ name: '', amount: '', day: 1, category: 'Nhà ở', source: sources[0]?.name || '' })
  function set(key, value) { setForm((old) => ({ ...old, [key]: value })) }
  return <Modal title="Thêm khoản định kỳ" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (form.name.trim() && Number(form.amount) > 0 && sources.length) onSubmit({ ...form, name: form.name.trim() }) }}><label>Tên khoản phí<input required value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Ví dụ: Tiền mạng" /></label><div className="form-grid"><label>Số tiền<div className="money-input"><input required type="number" min="1" value={form.amount} onChange={(e) => set('amount', e.target.value)} /><span>đ</span></div></label><label>Ngày hằng tháng<input required type="number" min="1" max="28" value={form.day} onChange={(e) => set('day', e.target.value)} /></label></div><div className="form-grid"><label>Danh mục<select value={form.category} onChange={(e) => set('category', e.target.value)}>{categories.filter((c) => c !== 'Thu nhập' && c !== 'Chuyển tiền').map((c) => <option key={c}>{c}</option>)}</select></label><label>Nguồn tiền<select required value={form.source} onChange={(e) => set('source', e.target.value)}>{sources.map((source) => <option key={source.id}>{source.name}</option>)}</select></label></div>{!sources.length && <p className="form-hint">Thêm nguồn tiền trước khi tạo khoản định kỳ.</p>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Hủy</button><button type="submit" className="primary-button" disabled={!sources.length}>Thêm định kỳ</button></div></form></Modal>
}

export default App
