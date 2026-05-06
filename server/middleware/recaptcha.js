import axios from 'axios';

/**
 * Verify Google reCAPTCHA token
 */
export const verifyRecaptcha = async (req, res, next) => {
  const recaptchaEnabled = String(process.env.RECAPTCHA_ENABLED || 'false').toLowerCase() === 'true';
  if (!recaptchaEnabled) {
    return next();
  }

  try {
    const { recaptchaToken } = req.body;
    
    if (!recaptchaToken) {
      return res.status(400).json({ 
        error: 'reCAPTCHA token is required.' 
      });
    }

    if (!process.env.RECAPTCHA_SECRET_KEY) {
      return res.status(500).json({ error: 'RECAPTCHA_SECRET_KEY is not configured.' });
    }

    // Verify with Google
    const response = await axios.post(
      'https://www.google.com/recaptcha/api/siteverify',
      null,
      {
        params: {
          secret: process.env.RECAPTCHA_SECRET_KEY,
          response: recaptchaToken,
        },
      }
    );

    if (!response.data.success) {
      return res.status(400).json({ 
        error: 'reCAPTCHA verification failed.' 
      });
    }

    // reCAPTCHA verified, continue
    next();
  } catch (error) {
    console.error('reCAPTCHA verification error:', error);
    // In production, you might want to fail closed
    // For development, we'll log and continue
    next();
  }
};

export default verifyRecaptcha;
