import Link from 'next/link';

export const metadata = {
  title: 'Data Deletion | GrassRoots Sports',
  description: 'How to request deletion of your GrassRoots Sports account and data.',
};

export default function DataDeletionPage() {
  return (
    <div className="min-h-screen bg-[#f4f2ee] py-16 px-4">
      <div className="max-w-2xl mx-auto">

        <div className="mb-8">
          <Link href="/" className="text-sm text-[#1a5c2a] font-semibold hover:underline">
            ← GrassRoots Sports
          </Link>
        </div>

        <h1 className="text-3xl font-black text-gray-900 mb-2">Data Deletion</h1>
        <p className="text-gray-500 text-sm mb-8">Last updated: December 2026</p>

        <div className="prose prose-sm text-gray-700 space-y-6">

          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-2">How to delete your account and data</h2>
            <p>
              You can request deletion of your GrassRoots Sports account and all associated data
              at any time. We will permanently delete your profile, activity history, and any
              personal information we hold within 30 days of your request.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-2">Request via WhatsApp</h2>
            <p>
              Send a WhatsApp message to{' '}
              <a
                href="https://wa.me/263782345678?text=DELETE%20MY%20ACCOUNT"
                className="text-[#1a5c2a] font-semibold hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                +263 78 234 5678
              </a>{' '}
              with the message: <strong>DELETE MY ACCOUNT</strong>
            </p>
            <p>Please include the email address or phone number associated with your account.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-2">Request via email</h2>
            <p>
              Email{' '}
              <a href="mailto:privacy@grassrootssports.live" className="text-[#1a5c2a] hover:underline">
                privacy@grassrootssports.live
              </a>{' '}
              with the subject line <strong>Account Deletion Request</strong> and include your name
              and the email address linked to your account.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-2">What gets deleted</h2>
            <ul className="list-disc list-inside space-y-1 text-gray-600">
              <li>Your account and login credentials</li>
              <li>Your player or athlete profile</li>
              <li>Your activity in The Arena (posts, likes, follows)</li>
              <li>Any uploaded videos or media</li>
              <li>Your AI coaching conversation history</li>
              <li>Any sponsorship case you created (unless legally required to retain)</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-2">What we may retain</h2>
            <p>
              We may retain certain records as required by Zimbabwean law (e.g. financial
              transaction records for a statutory period). These are stored securely and are
              not used for any other purpose.
            </p>
          </section>

          <section>
            <p className="text-gray-500">
              For more information see our{' '}
              <Link href="/privacy-policy" className="text-[#1a5c2a] hover:underline font-medium">
                Privacy Policy
              </Link>
              .
            </p>
          </section>

        </div>
      </div>
    </div>
  );
}
