import React, { useState } from 'react';
import { Dices, Gauge, Wifi } from 'lucide-react';
import type { GameSpeed } from '../types/game';

interface LobbyProps {
  nickname: string;
  setNickname: (val: string) => void;
  roomIdInput: string;
  setRoomIdInput: (val: string) => void;
  onCreateRoom: (speed: GameSpeed) => void;
  onJoinRoom: (code: string) => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  nickname,
  setNickname,
  roomIdInput,
  setRoomIdInput,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [selectedSpeed, setSelectedSpeed] = useState<GameSpeed>('SLOW');

  const speedOptions: { value: GameSpeed; label: string; desc: string }[] = [
    { value: 'SLOW', label: '느림 (추천)', desc: '연출 감상' },
    { value: 'NORMAL', label: '보통', desc: '표준 속도' },
    { value: 'FAST', label: '빠름', desc: '쾌속 진행' },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center justify-center gap-3 mb-2">
          <Dices className="w-9 h-9 text-emerald-400" />
          <h1 className="text-2xl font-bold tracking-tight">LIMIT DICE P2P</h1>
        </div>
        <p className="text-slate-400 text-xs text-center mb-6 flex items-center justify-center gap-1.5">
          <Wifi className="w-3.5 h-3.5 text-emerald-400" /> 서버 없는 완전 무서버 WebRTC 멀티플레이어
        </p>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">닉네임</label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="게임에서 사용할 닉네임"
              className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl focus:outline-none focus:border-emerald-500"
            />
          </div>

          {roomIdInput ? (
            <button
              onClick={() => onJoinRoom(roomIdInput)}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl transition shadow-lg shadow-emerald-900/30"
            >
              초대받은 방 ({roomIdInput.toUpperCase()}) P2P 참가하기
            </button>
          ) : (
            <>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase mb-1.5">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" /> 애니메이션(게임) 속도 설정
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {speedOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedSpeed(opt.value)}
                      className={`p-2.5 rounded-xl border text-center transition ${
                        selectedSpeed === opt.value
                          ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300'
                          : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[10px] opacity-75 mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => onCreateRoom(selectedSpeed)}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl transition shadow-lg shadow-emerald-900/30"
              >
                새 게임방 만들기 (내가 호스트)
              </button>
            </>
          )}

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="flex-shrink mx-3 text-slate-500 text-xs">또는 방 코드로 참가</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={roomIdInput}
              onChange={(e) => setRoomIdInput(e.target.value)}
              placeholder="방 코드 6자리"
              className="flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl uppercase focus:outline-none focus:border-emerald-500"
            />
            <button
              onClick={() => roomIdInput && onJoinRoom(roomIdInput)}
              className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 font-semibold rounded-xl transition"
            >
              참가
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};