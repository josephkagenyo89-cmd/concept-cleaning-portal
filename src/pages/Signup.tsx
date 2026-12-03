import { useEffect } from 'react';

const CUSTOMER_SIGNUP_URL = 'https://www.conceptcleaningservices.co.ke/auth?mode=signup';

/**
 * Customer registration belongs to the public website.
 * Keep this legacy ERP route as a compatibility redirect so old bookmarks
 * and links cannot create a second, disconnected customer signup flow.
 */
export default function Signup() {
  useEffect(() => {
    window.location.replace(CUSTOMER_SIGNUP_URL);
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="text-center space-y-3">
        <h1 className="text-xl font-semibold">Join the Concept Cleaning family</h1>
        <p className="text-sm text-muted-foreground">
          Taking you to the customer registration page on our website…
        </p>
        <a
          href={CUSTOMER_SIGNUP_URL}
          className="text-sm font-medium text-primary underline underline-offset-4"
        >
          Continue to customer registration
        </a>
      </div>
    </main>
  );
}
