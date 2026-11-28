import { screen, waitFor, within } from '@testing-library/react'
import { admin, renderApp, signIn, staff } from '@/test/renderApp'

async function open(path: string, account = admin, ready: RegExp | string = /Showing/) {
    const app = renderApp(path)
    await signIn(app.user, screen, account)
    await screen.findByText(ready)
    return app
}

const rowOf = (code: string) => screen.getByText(code).closest('tr')!
type User = Awaited<ReturnType<typeof open>>['user']

async function choose(user: User, select: HTMLElement, option: RegExp) {
    await user.selectOptions(select, await within(select).findByRole('option', { name: option }))
}

async function openRecord(user: User) {
    const buttons = screen.getAllByRole('button', { name: /record purchase/i })
    await user.click(buttons[buttons.length - 1])
    return screen.findByRole('dialog', { name: 'Record purchase' })
}

describe('Purchases screen', () => {
    it('lists purchases with what is owed, and the totals, for management', async () => {
        await open('/purchases')
        expect(screen.getByText(/of 10 purchases/)).toBeInTheDocument()
        expect(within(rowOf('PUR-0005')).getByText('Rejected')).toBeInTheDocument()
        expect(within(rowOf('PUR-0006')).getByText('₦750,000.00 owed')).toBeInTheDocument()
        expect(within(rowOf('PUR-0009')).getByText('Not priced')).toBeInTheDocument()
        expect(await screen.findByText('₦1,530,000.00')).toBeInTheDocument()
    })

    it('never sends staff a cost, an amount paid or an amount owed', async () => {
        await open('/purchases', staff)
        expect(screen.getByText('PUR-0006')).toBeInTheDocument()
        expect(screen.queryByRole('columnheader', { name: 'Total' })).not.toBeInTheDocument()
        expect(screen.queryByRole('columnheader', { name: 'Payment' })).not.toBeInTheDocument()
        expect(screen.queryByText(/₦/)).not.toBeInTheDocument()
        expect(screen.queryByLabelText('Filter by payment')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /price and approve/i })).not.toBeInTheDocument()
    })

    it('lets staff record a delivery with no prices, and stock goes up', async () => {
        const { user } = await open('/purchases', staff)
        const dialog = await openRecord(user)
        expect(within(dialog).queryByLabelText(/cost per unit/i)).not.toBeInTheDocument()
        expect(within(dialog).queryByLabelText(/amount paid/i)).not.toBeInTheDocument()
        await choose(user, within(dialog).getByLabelText(/^supplier(?!’)/i), /Northern Cement Depot/)
        await choose(user, within(dialog).getByLabelText(/^item 1/i), /Cement \(for block making\)/)
        await user.type(within(dialog).getByLabelText(/^quantity 1/i), '100')
        await user.click(within(dialog).getByRole('button', { name: 'Record purchase' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(screen.getByText('PUR-0011 recorded. Management will price it.')).toBeInTheDocument()
        expect(within(rowOf('PUR-0011')).getByText('Pending approval')).toBeInTheDocument()
    })

    it('lets management record a priced, paid purchase that is approved at once', async () => {
        const { user } = await open('/purchases')
        const dialog = await openRecord(user)
        await choose(user, within(dialog).getByLabelText(/^supplier(?!’)/i), /Rigasa Sand and Gravel/)
        await choose(user, within(dialog).getByLabelText(/^item 1/i), /Sharp sand/)
        await user.type(within(dialog).getByLabelText(/^quantity 1/i), '5')
        await user.type(within(dialog).getByLabelText(/^cost per unit 1/i), '28000')
        await user.click(within(dialog).getByRole('button', { name: 'Paid in full' }))
        await user.click(within(dialog).getByRole('button', { name: 'Record purchase' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(screen.getByText('PUR-0011 recorded and approved')).toBeInTheDocument()
        expect(within(rowOf('PUR-0011')).getByText('₦140,000.00')).toBeInTheDocument()
        expect(within(rowOf('PUR-0011')).getByText('Paid')).toBeInTheDocument()
    })

    it('wants a cost on every item when management records one', async () => {
        const { user } = await open('/purchases')
        const dialog = await openRecord(user)
        await choose(user, within(dialog).getByLabelText(/^supplier(?!’)/i), /Rigasa Sand and Gravel/)
        await choose(user, within(dialog).getByLabelText(/^item 1/i), /Sharp sand/)
        await user.type(within(dialog).getByLabelText(/^quantity 1/i), '5')
        await user.type(within(dialog).getByLabelText(/^amount paid now/i), '0')
        await user.click(within(dialog).getByRole('button', { name: 'Record purchase' }))
        expect(await within(dialog).findByText('Enter the cost per unit')).toBeInTheDocument()
    })

    it('lets management price and approve what staff recorded', async () => {
        const { user } = await open('/purchases')
        await user.click(screen.getByRole('button', { name: 'Price and approve PUR-0010' }))
        const dialog = await screen.findByRole('dialog', { name: 'Approve PUR-0010' })
        await user.type(within(dialog).getByLabelText(/^cost per unit 1/i), '9600')
        await user.type(within(dialog).getByLabelText(/^amount paid now/i), '200000')
        expect(within(dialog).getByText(/280,000\.00/)).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Approve' }))
        expect(await screen.findByText('PUR-0010 approved')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('PUR-0010')).getByText('Approved')).toBeInTheDocument())
        expect(within(rowOf('PUR-0010')).getByText('₦280,000.00 owed')).toBeInTheDocument()
    })

    it('will not approve without a cost', async () => {
        const { user } = await open('/purchases')
        await user.click(screen.getByRole('button', { name: 'Price and approve PUR-0010' }))
        const dialog = await screen.findByRole('dialog', { name: 'Approve PUR-0010' })
        await user.type(within(dialog).getByLabelText(/^amount paid now/i), '0')
        await user.click(within(dialog).getByRole('button', { name: 'Approve' }))
        expect(await within(dialog).findByText('Enter the cost per unit')).toBeInTheDocument()
    })

    it('pays a supplier later against an approved purchase', async () => {
        const { user } = await open('/purchases')
        await user.click(screen.getByRole('button', { name: 'View PUR-0006' }))
        const details = await screen.findByRole('dialog', { name: 'PUR-0006' })
        await user.click(within(details).getByRole('button', { name: 'Pay supplier' }))
        const pay = await screen.findByRole('dialog', { name: 'Pay supplier' })
        await user.click(within(pay).getByRole('button', { name: 'Whole balance' }))
        await user.click(within(pay).getByRole('button', { name: 'Record payment' }))
        expect(await screen.findByText('PUR-0006 is now fully paid')).toBeInTheDocument()
    })

    it('rejects a pending purchase and takes the goods back out of stock', async () => {
        const { user } = await open('/purchases')
        await user.click(screen.getByRole('button', { name: 'View PUR-0010' }))
        const details = await screen.findByRole('dialog', { name: 'PUR-0010' })
        await user.click(within(details).getByRole('button', { name: 'Reject' }))
        const confirm = await screen.findByRole('dialog', { name: 'Reject this purchase?' })
        await user.click(within(confirm).getByRole('button', { name: 'Reject purchase' }))
        expect(await screen.findByText('PUR-0010 was rejected and its goods taken out of stock')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('PUR-0010')).getByText('Rejected')).toBeInTheDocument())
    })

    it('cannot reject a purchase whose goods have already been used', async () => {
        const { user } = await open('/purchases')
        await user.click(screen.getByRole('button', { name: 'View PUR-0009' }))
        const details = await screen.findByRole('dialog', { name: 'PUR-0009' })
        await user.click(within(details).getByRole('button', { name: 'Reject' }))
        const confirm = await screen.findByRole('dialog', { name: 'Reject this purchase?' })
        await user.click(within(confirm).getByRole('button', { name: 'Reject purchase' }))
        expect(await screen.findByText(/has already been used/)).toBeInTheDocument()
        expect(within(rowOf('PUR-0009')).getByText('Pending approval')).toBeInTheDocument()
    })

    it('filters to purchases that still wait for approval', async () => {
        await open('/purchases?status=pending', admin, /of 2 purchases/)
        expect(screen.getByText('PUR-0009')).toBeInTheDocument()
        expect(screen.getByText('PUR-0010')).toBeInTheDocument()
    })
})