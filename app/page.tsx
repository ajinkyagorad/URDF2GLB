'use client';

import React, { useState, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stage } from '@react-three/drei';
import * as THREE from 'three';
import URDFLoader from 'urdf-loader';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Upload, Download, Settings2, FolderUp, FileUp } from 'lucide-react';

export default function App() {
  const [robot, setRobot] = useState<any>(null);
  const [joints, setJoints] = useState<any[]>([]);
  const [jointValues, setJointValues] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  
  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setError(null);
    let urdfFile: File | null = null;
    const stlFiles: Record<string, File> = {};

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const name = file.name.toLowerCase();
      if (name.endsWith('.urdf')) {
        urdfFile = file;
      } else if (name.endsWith('.stl')) {
        stlFiles[file.name] = file;
      }
    }

    if (!urdfFile) {
      setError('No URDF file found in the selection. Please select a URDF file along with STLs.');
      return;
    }

    try {
      const urdfText = await urdfFile.text();
      
      const manager = new THREE.LoadingManager();
      const loader = new URDFLoader(manager);
      
      loader.loadMeshCb = (path: string, manager: THREE.LoadingManager, done: (mesh: any, err?: any) => void) => {
        const fileName = path.split('/').pop();
        if (!fileName) {
          done(null, new Error('Invalid path'));
          return;
        }
        
        // Try to find the file case-insensitively
        const fileKey = Object.keys(stlFiles).find(k => k.toLowerCase() === fileName.toLowerCase());
        const file = fileKey ? stlFiles[fileKey] : null;

        if (file) {
          const url = URL.createObjectURL(file);
          const stlLoader = new STLLoader(manager);
          stlLoader.load(url, (geom) => {
            // Use a nice default material for the robot parts
            const material = new THREE.MeshStandardMaterial({ 
              color: 0x94a3b8, // slate-400
              roughness: 0.5,
              metalness: 0.5
            });
            const mesh = new THREE.Mesh(geom, material);
            done(mesh);
          }, undefined, (err) => {
            console.error(`Error loading STL ${fileName}:`, err);
            done(null, err);
          });
        } else {
          console.warn(`Mesh file not found in uploaded files: ${fileName}`);
          // Return an empty group so the rest of the robot still loads
          done(new THREE.Group());
        }
      };

      const parsedRobot = loader.parse(urdfText);
      
      // Rotate to match typical Three.js Y-up if the URDF is Z-up
      parsedRobot.rotation.x = -Math.PI / 2;

      setRobot(parsedRobot);

      // Extract joints
      const extractedJoints = Object.values(parsedRobot.joints).filter((j: any) => j.jointType !== 'fixed');
      setJoints(extractedJoints);
      
      const initialValues: Record<string, number> = {};
      extractedJoints.forEach((j: any) => {
        initialValues[j.name] = j.jointValue[0] || 0;
      });
      setJointValues(initialValues);
    } catch (err: any) {
      console.error('Error parsing URDF:', err);
      setError(`Failed to parse URDF: ${err.message}`);
    }
  };

  const handleJointChange = (name: string, value: number) => {
    setJointValues(prev => ({ ...prev, [name]: value }));
    if (robot && robot.joints[name]) {
      robot.joints[name].setJointValue(value);
    }
  };

  const exportGLB = () => {
    if (!robot) return;
    
    const exporter = new GLTFExporter();
    exporter.parse(
      robot,
      (gltf) => {
        const blob = new Blob([gltf as ArrayBuffer], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${robot.robotName || 'robot'}.glb`;
        a.click();
        URL.revokeObjectURL(url);
      },
      (err) => {
        console.error('Export failed:', err);
        alert('Failed to export GLB.');
      },
      { binary: true }
    );
  };

  return (
    <div className="flex h-screen w-full bg-neutral-50 text-neutral-900 font-sans overflow-hidden">
      {/* Sidebar */}
      <div className="w-80 bg-white border-r border-neutral-200 flex flex-col shadow-sm z-10 shrink-0">
        <div className="p-6 border-b border-neutral-100">
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-indigo-600" />
            URDF to GLB
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Upload URDF and STL files, adjust poses, and export.
          </p>
        </div>

        <div className="p-6 border-b border-neutral-100 space-y-4">
          <div className="flex gap-3 w-full">
            <label className="flex-1 flex flex-col items-center justify-center h-24 border-2 border-dashed border-neutral-300 rounded-xl cursor-pointer bg-neutral-50 hover:bg-neutral-100 transition-colors">
              <FileUp className="w-6 h-6 text-neutral-400 mb-1" />
              <span className="text-xs font-medium text-neutral-600">Files</span>
              <input 
                type="file" 
                className="hidden" 
                multiple 
                accept=".urdf,.stl" 
                onChange={handleFiles} 
              />
            </label>
            <label className="flex-1 flex flex-col items-center justify-center h-24 border-2 border-dashed border-neutral-300 rounded-xl cursor-pointer bg-neutral-50 hover:bg-neutral-100 transition-colors">
              <FolderUp className="w-6 h-6 text-neutral-400 mb-1" />
              <span className="text-xs font-medium text-neutral-600">Folder</span>
              <input 
                type="file" 
                className="hidden" 
                {...({ webkitdirectory: "true" } as any)}
                onChange={handleFiles} 
              />
            </label>
          </div>
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-100">
              {error}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500 mb-4">
            Joint Controls
          </h2>
          {!robot ? (
            <p className="text-sm text-neutral-400 italic">Upload a robot to see joints.</p>
          ) : joints.length === 0 ? (
            <p className="text-sm text-neutral-400 italic">No adjustable joints found.</p>
          ) : (
            <div className="space-y-6">
              {joints.map((joint) => {
                const limit = joint.limit || { lower: -Math.PI, upper: Math.PI };
                // Some URDFs don't specify limits properly
                const min = limit.lower === 0 && limit.upper === 0 ? -Math.PI : limit.lower;
                const max = limit.lower === 0 && limit.upper === 0 ? Math.PI : limit.upper;
                
                return (
                  <div key={joint.name} className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-medium text-neutral-700 truncate pr-2" title={joint.name}>
                        {joint.name}
                      </label>
                      <span className="text-xs font-mono text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded">
                        {jointValues[joint.name]?.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={0.01}
                      value={jointValues[joint.name] || 0}
                      onChange={(e) => handleJointChange(joint.name, parseFloat(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-6 border-t border-neutral-100 bg-neutral-50">
          <button
            onClick={exportGLB}
            disabled={!robot}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-neutral-300 disabled:cursor-not-allowed text-white font-medium py-2.5 px-4 rounded-lg transition-colors"
          >
            <Download className="w-4 h-4" />
            Export GLB
          </button>
        </div>
      </div>

      {/* 3D Viewer */}
      <div className="flex-1 relative bg-neutral-100">
        {robot ? (
          <Canvas shadows camera={{ position: [2, 2, 2], fov: 50 }}>
            <color attach="background" args={['#f5f5f5']} />
            <Stage environment="city" intensity={0.5} adjustCamera>
              <primitive object={robot} />
            </Stage>
            <OrbitControls makeDefault />
          </Canvas>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="text-neutral-400 font-medium">Upload files to view 3D model</p>
          </div>
        )}
      </div>
    </div>
  );
}
