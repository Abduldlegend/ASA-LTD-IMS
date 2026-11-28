import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { addDays, format } from 'date-fns'
import { admin, renderApp, signIn, staff } from '@/test/renderApp'

async function open(path: string, account = admin, ready: RegExp | string = /Showing/) {
    const app = renderApp(path)
    await signIn(app.user, screen, account)
    await screen.findByText(ready)
    return app
}

const rowOf = (code: string) => screen.getByText(code).closest('tr')!
type User = Awaited<ReturnType<typeof open>>['user']
const day = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd')

async function view(user: User, code: string) {
    await user.click(screen.getByRole('button', { name: `View ${code}` }))
    return screen.findByRole('dialog', { name: code })
}

async function choose(user: User, select: HTMLElement, option: RegExp) {
    await user.selectOptions(select, await within(select).findByRole('option', { name: option }))
}

describe('Deliveries screen', () => {
    it('lists deliveries with where each one has got to', async () => {
        await open('/deliveries')
        expect(screen.getByText(/of 8 deliveries/)).toBeInTheDocument()
        expect(within(rowOf('DEL-0007')).getByText('In transit')).toBeInTheDocument()
        expect(within(rowOf('DEL-0006')).getByText('Late')).toBeInTheDocument()
        expect(within(rowOf('DEL-0008')).getByText('Not assigned')).toBeInTheDocument()
        expect(within(rowOf('DEL-0004')).getByText('Nobody at the site')).toBeInTheDocument()
    })

    it('shows staff the same screen, since it carries no money', async () => {
        await open('/deliveries', staff)
        expect(screen.getByText('DEL-0001')).toBeInTheDocument()
        expect(screen.queryByText(/₦/)).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: /arrange delivery/i })).toBeInTheDocument()
    })

    it('filters by status', async () => {
        await open('/deliveries?status=failed', admin, /of 1 deliveries/)
        expect(screen.getByText('DEL-0004')).toBeInTheDocument()
    })

    it('arranges a delivery for a sale, filling in the address from the customer', async () => {
        const { user } = await open('/deliveries')
        const buttons = screen.getAllByRole('button', { name: /arrange delivery/i })
        await user.click(buttons[buttons.length - 1])
        const dialog = await screen.findByRole('dialog', { name: 'Arrange delivery' })
        const sale = within(dialog).getByLabelText(/^sale/i)
        expect(within(sale).queryByRole('option', { name: /SAL-0002/ })).not.toBeInTheDocument()
        await choose(user, sale, /SAL-0013/)
        await user.clear(within(dialog).getByLabelText(/^phone to call/i))
        await user.type(within(dialog).getByLabelText(/^phone to call/i), '08031234567')
        await user.type(within(dialog).getByLabelText(/^delivery address/i), '5 Constitution Road, Kaduna')
        fireEvent.change(within(dialog).getByLabelText(/^delivery date/i), { target: { value: day(2) } })
        await user.click(within(dialog).getByRole('button', { name: 'Arrange delivery' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(screen.getByText('DEL-0009 arranged')).toBeInTheDocument()
        expect(within(rowOf('DEL-0009')).getByText('Pending')).toBeInTheDocument()
    })

    it('makes a delivery assigned when a driver and vehicle are given', async () => {
        const { user } = await open('/deliveries')
        const buttons = screen.getAllByRole('button', { name: /arrange delivery/i })
        await user.click(buttons[buttons.length - 1])
        const dialog = await screen.findByRole('dialog', { name: 'Arrange delivery' })
        await choose(user, within(dialog).getByLabelText(/^sale/i), /SAL-0013/)
        await user.type(within(dialog).getByLabelText(/^delivery address/i), '5 Constitution Road, Kaduna')
        await user.type(within(dialog).getByLabelText(/^phone to call/i), '08031234567')
        await user.type(within(dialog).getByLabelText(/^driver/i), 'Sani Abubakar')
        await user.click(within(dialog).getByRole('button', { name: 'Arrange delivery' }))
        expect(await within(dialog).findByText('Add the vehicle too, or clear the driver')).toBeInTheDocument()
        await user.type(within(dialog).getByLabelText(/^vehicle/i), 'ZRA 118 KD')
        await user.click(within(dialog).getByRole('button', { name: 'Arrange delivery' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(within(rowOf('DEL-0009')).getByText('Assigned')).toBeInTheDocument()
    })

    it('assigns a driver to a pending delivery by editing it', async () => {
        const { user } = await open('/deliveries')
        const details = await view(user, 'DEL-0008')
        await user.click(within(details).getByRole('button', { name: 'Edit' }))
        const dialog = await screen.findByRole('dialog', { name: 'Edit DEL-0008' })
        await user.type(within(dialog).getByLabelText(/^driver/i), 'Musa Danjuma')
        await user.type(within(dialog).getByLabelText(/^vehicle/i), 'Tipper KDN 421 XA')
        await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
        expect(await screen.findByText('DEL-0008 updated')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('DEL-0008')).getByText('Assigned')).toBeInTheDocument())
    })

    it('takes a delivery from assigned, to on the road, to delivered', async () => {
        const { user } = await open('/deliveries')
        let details = await view(user, 'DEL-0006')
        await user.click(within(details).getByRole('button', { name: 'Start trip' }))
        expect(await screen.findByText('DEL-0006 is on the road')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('DEL-0006')).getByText('In transit')).toBeInTheDocument())
        details = await view(user, 'DEL-0006')
        await user.click(within(details).getByRole('button', { name: 'Mark delivered' }))
        expect(await screen.findByText('DEL-0006 marked as delivered')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('DEL-0006')).getByText('Delivered')).toBeInTheDocument())
    })

    it('records why a delivery failed, then reschedules it', async () => {
        const { user } = await open('/deliveries')
        const details = await view(user, 'DEL-0007')
        await user.click(within(details).getByRole('button', { name: 'Couldn’t deliver' }))
        const fail = await screen.findByRole('dialog', { name: 'Delivery failed' })
        await user.click(within(fail).getByRole('button', { name: 'Mark as failed' }))
        expect(await within(fail).findByText(/Say what went wrong/)).toBeInTheDocument()
        await user.type(within(fail).getByLabelText(/what went wrong/i), 'Road was flooded')
        await user.click(within(fail).getByRole('button', { name: 'Mark as failed' }))
        expect(await screen.findByText('DEL-0007 marked as failed')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('DEL-0007')).getByText('Road was flooded')).toBeInTheDocument())

        const again = await view(user, 'DEL-0007')
        await user.click(within(again).getByRole('button', { name: 'Reschedule' }))
        const form = await screen.findByRole('dialog', { name: 'Reschedule DEL-0007' })
        fireEvent.change(within(form).getByLabelText(/^delivery date/i), { target: { value: day(3) } })
        await user.click(within(form).getByRole('button', { name: 'Reschedule' }))
        expect(await screen.findByText('DEL-0007 rescheduled')).toBeInTheDocument()
        await waitFor(() => expect(within(rowOf('DEL-0007')).getByText('Assigned')).toBeInTheDocument())
    })

    it('cannot change a delivery that has arrived', async () => {
        const { user } = await open('/deliveries')
        const details = await view(user, 'DEL-0001')
        expect(within(details).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
        expect(within(details).queryByRole('button', { name: 'Start trip' })).not.toBeInTheDocument()
        expect(within(details).getByText('History')).toBeInTheDocument()
    })
})