package com.ultron.phone

import org.junit.Assert.*
import org.junit.Test

class ScreenLabRulesTest {
    @Test fun restrictedKeys() {
        assertTrue(DnzScreenLabService.validKeys("12+34="))
        assertFalse(DnzScreenLabService.validKeys("12345678901234567"))
        assertFalse(DnzScreenLabService.validKeys("send"))
        assertEquals('7', DnzScreenLabService.calculatorKey("7", null, "com.miui.calculator:id/btn_7"))
        assertEquals('+', DnzScreenLabService.calculatorKey("+", null, null))
        assertNull(DnzScreenLabService.calculatorKey("7", null, "x:id/digit_8"))
        assertNull(DnzScreenLabService.calculatorKey("Pay", "Send", null))
    }
}
