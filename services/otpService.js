const NodeCache = require('node-cache');

// OTP cache: 5 minute TTL
const otpCache = new NodeCache({ stdTTL: 300 });

/**
 * OTP Service - abstracts delivery mechanism.
 *
 * SWITCHING PROVIDERS:
 *   Set OTP_PROVIDER in .env:
 *     OTP_PROVIDER=terminal   -> logs OTP to server console (development)
 *     OTP_PROVIDER=twilio     -> sends SMS via Twilio
 *     OTP_PROVIDER=supabase   -> uses Supabase phone auth
 */

const provider = process.env.OTP_PROVIDER || 'terminal';

const otpService = {
  /**
   * Generate, store, and send a 6-digit OTP to the given phone number.
   * Returns { success, message }
   */
  async sendOTP(phone) {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpCache.set(phone, otp);

    switch (provider) {
      case 'terminal': {
        console.log('\n╔═══════════════════════════════╗');
        console.log(`║  📱 OTP for ${phone.padEnd(15)} ║`);
        console.log(`║  🔑 Code: ${otp}                  ║`);
        console.log('╚═══════════════════════════════╝\n');
        return { success: true, message: `OTP logged to terminal (dev mode)` };
      }

      case 'twilio': {
        const twilio = require('twilio');
        const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
        await client.messages.create({
          body: `Your Zanika OTP is: ${otp}`,
          from: process.env.TWILIO_FROM_NUMBER,
          to: phone,
        });
        return { success: true, message: `OTP sent via Twilio to ${phone}` };
      }

      case 'supabase': {
        const supabase = require('../services/supabaseClient');
        const { error } = await supabase.auth.signInWithOtp({ phone });
        if (error) throw error;
        // For Supabase mode, OTP is not stored in cache (Supabase handles it)
        otpCache.del(phone);
        return { success: true, message: `OTP sent via Supabase to ${phone}` };
      }

      default:
        throw new Error(`Unknown OTP_PROVIDER: "${provider}". Valid options: terminal, twilio, supabase`);
    }
  },

  /**
   * Verify a submitted OTP for a phone number.
   * For Supabase mode, this should be handled by the Supabase verify endpoint.
   * Returns { valid: boolean }
   */
  verifyOTP(phone, submittedOtp) {
    if (provider === 'supabase') {
      // Supabase verifies its own OTP — verifyOTP in supabase mode is a no-op here.
      return { valid: true, supabaseMode: true };
    }

    const stored = otpCache.get(phone);
    if (!stored) return { valid: false, reason: 'OTP expired or not requested' };
    if (stored !== submittedOtp.trim()) return { valid: false, reason: 'Incorrect OTP' };

    otpCache.del(phone); // One-time use
    return { valid: true };
  },
};

module.exports = otpService;
