'use client';
import {
  useUser,
  useAuth,
  useFirestore,
  useMemoFirebase,
} from '@/firebase';
import { initiateEmailSignIn } from '@/firebase/non-blocking-login';
import {
  addDocumentNonBlocking,
  setDocumentNonBlocking,
} from '@/firebase/non-blocking-updates';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  LogIn,
  LogOut,
  Clock,
  Briefcase,
  Trash2,
  FileDown,
  Printer,
  UserPlus,
} from 'lucide-react';
import {
  collection,
  doc,
  serverTimestamp,
  Timestamp,
  query,
  where,
  orderBy,
} from 'firebase/firestore';
import { useCollection } from '@/firebase/firestore/use-collection';
import { format, formatDuration, intervalToDuration } from 'date-fns';
import { useMemo, useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import Link from 'next/link';

type TimeEntry = {
  id: string;
  start: Timestamp;
  end: Timestamp;
  duration: number; // in hours
};

export default function Home() {
  const { user, isUserLoading } = useUser();

  if (isUserLoading) {
    return <div>Loading...</div>;
  }

  if (!user) {
    return <AuthPage />;
  }

  return <Dashboard />;
}

function AuthPage() {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = () => {
    initiateEmailSignIn(auth, email, password);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center">
          <CardTitle className="text-3xl font-bold flex items-center justify-center gap-2">
            <Clock className="w-8 h-8 text-primary" />
            Time Tracker
          </CardTitle>
          <CardDescription>
            Sign in to your account to track your work hours
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button onClick={handleLogin} className="w-full">
            <LogIn className="mr-2 h-4 w-4" /> Sign In
          </Button>
          <div className="text-center text-sm text-muted-foreground">
            Don't have an account?{' '}
            <Link href="/register" className="text-primary hover:underline">
              Register now
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Dashboard() {
  const auth = useAuth();
  const firestore = useFirestore();
  const { user } = useUser();
  const [checkInTime, setCheckInTime] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());

  const timeEntriesRef = useMemoFirebase(
    () =>
      user
        ? query(
            collection(firestore, 'users', user.uid, 'time_entries'),
            orderBy('timestamp', 'desc')
          )
        : null,
    [firestore, user]
  );

  const { data: entries, isLoading: entriesLoading } =
    useCollection<any>(timeEntriesRef);

  const today = format(new Date(), 'yyyy-MM-dd');
  const latestCheckIn = useMemo(
    () =>
      entries?.find(
        (entry) => entry.type === 'CHECK_IN' && entry.date === today && entry.timestamp
      ),
    [entries, today]
  );
  const latestCheckOut = useMemo(
    () =>
      entries?.find(
        (entry) => entry.type === 'CHECK_OUT' && entry.date === today && entry.timestamp
      ),
    [entries, today]
  );

  const isCheckedIn = useMemo(() => {
    if (!latestCheckIn) return false;
    if (!latestCheckOut) return true;
    return latestCheckIn.timestamp.toMillis() > latestCheckOut.timestamp.toMillis();
  }, [latestCheckIn, latestCheckOut]);

  const endedDay = useMemo(() => {
    return latestCheckOut?.reason === 'End of day';
  }, [latestCheckOut]);

  useEffect(() => {
    if (isCheckedIn && latestCheckIn && latestCheckIn.timestamp) {
      setCheckInTime(latestCheckIn.timestamp.toDate());
    } else {
      setCheckInTime(null);
    }
  }, [isCheckedIn, latestCheckIn]);


  const handleCheckIn = () => {
    if (!user) return;
    const now = new Date();
    addDocumentNonBlocking(
      collection(firestore, 'users', user.uid, 'time_entries'),
      {
        userId: user.uid,
        date: format(now, 'yyyy-MM-dd'),
        timestamp: serverTimestamp(),
        type: 'CHECK_IN',
      }
    );
  };

  const handleCheckOut = (reason: string) => {
    if (!user) return;
    addDocumentNonBlocking(
      collection(firestore, 'users', user.uid, 'time_entries'),
      {
        userId: user.uid,
        date: format(new Date(), 'yyyy-MM-dd'),
        timestamp: serverTimestamp(),
        type: 'CHECK_OUT',
        reason: reason,
      }
    );
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatHours = (hours: number) => {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}m`;
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="bg-card border-b">
        <div className="container mx-auto p-4 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <Clock className="w-8 h-8 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">
              Work Hours Calculator
            </h1>
          </div>
          <Button variant="outline" onClick={() => auth.signOut()}>
            <LogOut className="mr-2 h-4 w-4" /> Logout
          </Button>
        </div>
      </header>

      <main className="container mx-auto p-4 sm:p-6 md:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <div className="lg:sticky lg:top-8 space-y-8">
              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock /> Time Tracker
                  </CardTitle>
                  <CardDescription>
                    {isCheckedIn
                      ? 'You are currently checked in.'
                      : 'Click Check In to start your session.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center gap-4">
                  <div className="text-5xl font-bold font-mono">
                    {format(currentTime, 'HH:mm:ss')}
                  </div>
                  {!isCheckedIn ? (
                    <Button
                      onClick={handleCheckIn}
                      className="w-full"
                      size="lg"
                      disabled={endedDay}
                    >
                      <LogIn className="mr-2 h-4 w-4" /> Check In
                    </Button>
                  ) : (
                    <div className="w-full space-y-2">
                       <Button onClick={() => handleCheckOut('Short break')} className="w-full" size="lg" variant="outline">
                        Short Break
                      </Button>
                       <Button onClick={() => handleCheckOut('Lunch break')} className="w-full" size="lg" variant="outline">
                        Lunch Break
                      </Button>
                      <Button onClick={() => handleCheckOut('End of day')} className="w-full" size="lg" variant="destructive">
                        <LogOut className="mr-2 h-4 w-4" /> End of Day
                      </Button>
                    </div>
                  )}
                  {checkInTime && (
                    <p className="text-sm text-muted-foreground">
                      Checked in at: {format(checkInTime, 'HH:mm')}
                    </p>
                  )}
                  {endedDay && !isCheckedIn && (
                     <p className="text-sm text-muted-foreground">
                       You have ended your day.
                     </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
          <div className="lg:col-span-2 space-y-8" id="print-area">
            <h2 className="text-2xl font-bold hidden print-title">
              Work Hours Report
            </h2>

            <Card className="shadow-lg card-to-print">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase /> Work Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg">
                  <CardDescription>Total Hours</CardDescription>
                  <p className="text-3xl font-bold text-primary">
                    {formatHours(0)}
                  </p>
                </div>
                <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg">
                  <CardDescription>Overtime</CardDescription>
                  <p className="text-3xl font-bold text-accent">
                    {formatHours(0)}
                  </p>
                </div>
                <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg no-print">
                  <label
                    htmlFor="standardDay"
                    className="text-sm text-muted-foreground mb-2"
                  >
                    Standard Daily Hours
                  </label>
                  <Input
                    id="standardDay"
                    type="number"
                    value={8.5}
                    readOnly
                    className="w-24 text-center text-lg font-bold"
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-lg card-to-print">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Logged Entries</CardTitle>
                  <CardDescription>
                    A list of all your logged work sessions.
                  </CardDescription>
                </div>
                <div className="flex gap-2 no-print">
                  <Button variant="outline" size="sm">
                    <FileDown className="mr-2 h-4 w-4" />
                    Export CSV
                  </Button>
                  <Button variant="outline" size="sm">
                    <Printer className="mr-2 h-4 w-4" />
                    Print
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="text-right no-print">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entriesLoading ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center h-24">
                            Loading entries...
                          </TableCell>
                        </TableRow>
                      ) : entries && entries.length > 0 ? (
                        entries.map((entry) => (
                          <TableRow key={entry.id}>
                            <TableCell>{entry.type}</TableCell>
                            <TableCell>
                              {entry.timestamp
                                ? format(
                                    entry.timestamp.toDate(),
                                    'MMM d, yyyy HH:mm'
                                  )
                                : 'Pending...'}
                            </TableCell>
                            <TableCell>{entry.reason || 'N/A'}</TableCell>
                            <TableCell className="text-right no-print">
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Delete entry"
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center h-24">
                            No entries logged yet.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
