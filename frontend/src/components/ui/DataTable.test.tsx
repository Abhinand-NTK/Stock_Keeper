import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DataTable, type Column } from './DataTable'
import { FilterPanel } from './FilterPanel'

interface Row {
  id: number
  name: string
}
const columns: Column<Row>[] = [
  { key: 'id', header: 'ID', render: (r) => r.id },
  { key: 'name', header: 'Name', sortKey: 'name', render: (r) => r.name },
]
const rows: Row[] = [
  { id: 1, name: 'Bolt' },
  { id: 2, name: 'Nut' },
]

function setup(props: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  const handlers = { onOrderingChange: vi.fn(), onPage: vi.fn(), onPageSize: vi.fn() }
  render(
    <DataTable
      aria-label="Things"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      ordering=""
      onOrderingChange={handlers.onOrderingChange}
      pagination={{ page: 2, pageSize: 10, count: 53, onPage: handlers.onPage, onPageSize: handlers.onPageSize }}
      {...props}
    />,
  )
  return handlers
}

describe('DataTable', () => {
  it('renders rows and cycles sorting from the header', async () => {
    const { onOrderingChange } = setup()
    expect(within(screen.getByRole('table', { name: 'Things' })).getAllByRole('row')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: /name/i }))
    expect(onOrderingChange).toHaveBeenCalledWith('name')
  })

  it('marks the sorted column for assistive tech', () => {
    setup({ ordering: '-name' })
    expect(screen.getByRole('columnheader', { name: /name/i })).toHaveAttribute('aria-sort', 'descending')
  })

  it('shows numbered pages, entry range and rows-per-page', async () => {
    const { onPage, onPageSize } = setup()
    expect(screen.getByText(/showing/i)).toHaveTextContent('Showing 11 to 20 of 53 entries')
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(screen.getByRole('button', { name: 'Page 6' }))
    expect(onPage).toHaveBeenCalledWith(6)
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onPage).toHaveBeenCalledWith(3)
    await userEvent.selectOptions(screen.getByLabelText('Rows per page'), '50')
    expect(onPageSize).toHaveBeenCalledWith(50)
  })

  it('shows the loader on first load and an overlay while refreshing', () => {
    const { unmount } = render(<DataTable columns={columns} rows={undefined} rowKey={(r) => r.id} isLoading />)
    expect(screen.getByRole('status', { name: /loading records/i })).toBeInTheDocument()
    unmount()
    setup({ isFetching: true })
    expect(screen.getByRole('status', { name: /refreshing/i })).toBeInTheDocument()
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')
  })

  it('shows an empty state', () => {
    setup({ rows: [], emptyTitle: 'Nothing here' })
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })
})

describe('FilterPanel', () => {
  it('applies the draft only on Filter, and Clear resets', async () => {
    const onApply = vi.fn()
    const onClear = vi.fn()
    render(
      <FilterPanel
        title="Products"
        values={{ search: '', status: '' }}
        onApply={onApply}
        onClear={onClear}
        fields={[
          { type: 'text', key: 'search', label: 'Name' },
          { type: 'select', key: 'status', label: 'Status', options: [{ value: 'true', label: 'Active' }] },
        ]}
      />,
    )
    await userEvent.type(screen.getByLabelText('Name'), '  bolt ')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'true')
    expect(onApply).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Filter' }))
    expect(onApply).toHaveBeenCalledWith({ search: 'bolt', status: 'true' })

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onClear).toHaveBeenCalled()
    expect(screen.getByLabelText('Name')).toHaveValue('')
  })

  it('can collapse the field grid with Advanced search', async () => {
    render(<FilterPanel title="X" values={{}} onApply={vi.fn()} onClear={vi.fn()} fields={[{ type: 'text', key: 'q', label: 'Query' }]} />)
    await userEvent.click(screen.getByRole('button', { name: /advanced search/i }))
    expect(screen.queryByLabelText('Query')).not.toBeInTheDocument()
  })
})
