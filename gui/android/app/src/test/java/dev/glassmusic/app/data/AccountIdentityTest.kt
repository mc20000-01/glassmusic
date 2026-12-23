package dev.glassmusic.app.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountIdentityTest {
    @Test
    fun `a different username ends the inherited session`() {
        assertTrue(identityChanged("alice", "bob"))
        assertTrue(identityChanged("Alice", "BOB"))
    }

    @Test
    fun `the same account and a fresh device are allowed`() {
        assertFalse(identityChanged("alice", "alice"))
        assertFalse(identityChanged("alice", "ALICE"))
        assertFalse(identityChanged(null, "bob"))
        assertFalse(identityChanged("", "bob"))
    }
}
