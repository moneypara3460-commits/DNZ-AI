package com.ultron.phone
import org.junit.Assert.*
import org.junit.Test
class GuidedScreenRulesTest {
    @Test fun limitedTasks() {
        assertEquals("profile", DnzGuidedScreen.parse("Instagram profil")?.goal)
        assertEquals("CNC", DnzGuidedScreen.parse("YouTube ara | CNC", true)?.query)
        assertEquals(true, DnzGuidedScreen.parse("LAB kaydır", true)?.ai)
        assertNull(DnzGuidedScreen.parse("WhatsApp mesaj gönder"))
        assertNull(DnzGuidedScreen.parse("LAB yaz | şifre 1234"))
        assertNull(DnzGuidedScreen.parse("YouTube ara | "))
        assertNull(DnzGuidedScreen.parse("Instagram profil | fazladan"))
    }
}
