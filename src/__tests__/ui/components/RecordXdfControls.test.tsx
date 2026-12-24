import { test, assert } from '@neurodevs/node-tdd'
import { render, screen } from '@testing-library/react'

import RecordXdfControls, {
    RecordXdfControlsProps,
} from '../../../ui/components/RecordXdfControls'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class RecordXdfControlsTest extends AbstractPackageTest {
    @test()
    protected static async notesThatNothingIsSavedInTheDemo() {
        this.render({ isDemo: true })

        assert.isTruthy(
            screen.queryByText('(not saved in demo)'),
            'Did not note that nothing is saved in the demo!'
        )
    }

    @test()
    protected static async keepsTheToggleNamedRecordXdfInTheDemo() {
        this.render({ isDemo: true })

        assert.isTruthy(
            screen.queryByRole('checkbox', { name: 'Record XDF' }),
            'Did not keep the toggle named Record XDF in the demo!'
        )
    }

    @test()
    protected static async addsNoNoteOutsideTheDemo() {
        this.render()

        assert.isNull(
            screen.queryByText('(not saved in demo)'),
            'Added a demo note outside the demo!'
        )
    }

    private static render(props: Partial<RecordXdfControlsProps> = {}) {
        render(
            <RecordXdfControls
                isOn={false}
                onIsOnChange={() => {}}
                directory=""
                name=""
                isLocked={false}
                isBrowsing={false}
                onBrowse={() => {}}
                onDirectoryChange={() => {}}
                onNameChange={() => {}}
                {...props}
            />
        )
    }
}
