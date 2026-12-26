import { useState } from 'react';
import type { Task } from './types';
export default function App() { const [items] = useState<Task[]>([{ id: '1', title: 'Demo' }]); return <div className='sm:p-4'><button onClick={() => console.log(items.length)}>Klik</button></div>; }