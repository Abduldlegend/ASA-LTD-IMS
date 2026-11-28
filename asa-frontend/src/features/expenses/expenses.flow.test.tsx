import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { admin, renderApp, signIn, staff } from '@/test/renderApp'

async function open(path: string, account = admin, ready: RegExp | string = /Showing/) {
    const app = renderApp(path)
    await signIn(app.user, screen, account)
    await screen.findByText(ready)
    return app
}

const rowOf = (code: string) => screen.getByText(code).closest('tr')!
type User = Awaited<ReturnType<typeof open>>['user']

async function view(user: User, code: string) {
    await user.click(screen.getByRole('button', { name: `View ${code}` }))
    return screen.findByRole('dialog', { name: code })
}

async function openRecord(user: User) {
    const buttons = screen.getAllByRole('button', { name: /record expense/i })
    await user.click(buttons[buttons.length - 1])
    return screen.findByRole('dialog', { name: 'Record expense' })
}

async function fillAndRecord(user: User, dialog: HTMLElement, amount = '12345') {
    await user.selectOptions(within(dialog).getByLabelText(/^category/i), 'fuel')
    await user.type(within(dialog).getByLabelText(/^what was it for/i), 'Diesel top-up')
    await user.type(within(dialog).getByLabelText(/^amount/i), amount)
    await user.click(within(dialog).getByRole('button', { name: 'Record expense' }))
}

describe('Expenses screen', () => {
    it('is not open to staff', async () => {
        await open('/expenses', staff, /don't have access/)
        expect(screen.queryByText('EXP-0001')).not.toBeInTheDocument()
    })

    it('lists expenses, with a voided one struck out and explained', async () => {
        const { user } = await open('/expenses')
        expect(screen.getByText(/of 16 expenses/)).toBeInTheDocument()
        expect(within(rowOf('EXP-0011')).getByText('Voided')).toBeInTheDocument()
        expect(within(rowOf('EXP-0012')).getByText('Recorded')).toBeInTheDocument()
        const details = await view(user, 'EXP-0011')
        expect(within(details).getByText(/Voided by Abdulkadir Musa/)).toBeInTheDocument()
        expect(within(details).getByText(/Entered twice/)).toBeInTheDocument()
        expect(within(details).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
        expect(within(details).queryByRole('button', { name: 'Void' })).not.toBeInTheDocument()
    })

    it('filters by category', async () => {
        await open('/expenses?category=fuel', admin, /of 3 expenses/)
        expect(screen.getByText('EXP-0004')).toBeInTheDocument()
        expect(screen.queryByText('EXP-0001')).not.toBeInTheDocument()
    })

    it('asks for what is missing when recording', async () => {
        const { user } = await open('/expenses')
        const dialog = await openRecord(user)
        await user.click(within(dialog).getByRole('button', { name: 'Record expense' }))
        expect(await within(dialog).findByText('Choose a category')).toBeInTheDocument()
        expect(within(dialog).getByText('Say what it was for')).toBeInTheDocument()
        expect(within(dialog).getByText('Enter the amount')).toBeInTheDocument()
    })

    it('records an expense, and the totals move', async () => {
        const { user } = await open('/expenses')
        const spentToday = screen.getByText('Spent today').closest('div')!.parentElement!
        expect(within(spentToday).getByText('₦0.00')).toBeInTheDocument()
        const dialog = await openRecord(user)
        await fillAndRecord(user, dialog)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(screen.getByText('EXP-0017 recorded')).toBeInTheDocument()
        expect(within(rowOf('EXP-0017')).getByText('₦12,345.00')).toBeInTheDocument()
        await waitFor(() => expect(within(spentToday).getByText('₦12,345.00')).toBeInTheDocument())
        expect(screen.getByText('This month by category')).toBeInTheDocument()
    })

    it('keeps this month’s expenses and drops older ones when the period is chosen', async () => {
        const { user } = await open('/expenses')
        const dialog = await openRecord(user)
        await fillAndRecord(user, dialog)
        await screen.findAllByText('EXP-0017 recorded')
        await user.selectOptions(screen.getByLabelText('Filter by period'), 'this_month')
        await waitFor(() => expect(screen.queryByText('EXP-0001')).not.toBeInTheDocument())
        expect(screen.getByText('EXP-0017')).toBeInTheDocument()
    })

    it('corrects an expense', async () => {
        const { user } = await open('/expenses')
        const details = await view(user, 'EXP-0016')
        await user.click(within(details).getByRole('button', { name: 'Edit' }))
        const dialog = await screen.findByRole('dialog', { name: 'Edit EXP-0016' })
        const amount = within(dialog).getByLabelText(/^amount/i)
        await user.clear(amount)
        await user.type(amount, '25000')
        await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
        expect(await screen.findByText('EXP-0016 updated')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('EXP-0016')).getByText('₦25,000.00')).toBeInTheDocument())
    })

    it('voids an expense only with a reason', async () => {
        const { user } = await open('/expenses')
        const details = await view(user, 'EXP-0016')
        await user.click(within(details).getByRole('button', { name: 'Void' }))
        const dialog = await screen.findByRole('dialog', { name: 'Void this expense?' })
        await user.click(within(dialog).getByRole('button', { name: 'Void expense' }))
        expect(await within(dialog).findByText(/Say why/)).toBeInTheDocument()
        fireEvent.change(within(dialog).getByLabelText(/why is it being voided/i), { target: { value: 'Wrong amount entered' } })
        await user.click(within(dialog).getByRole('button', { name: 'Void expense' }))
        expect(await screen.findByText('EXP-0016 voided')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('EXP-0016')).getByText('Voided')).toBeInTheDocument())
    })
})